import type { Inferencia, Motor, Rede } from "./tipos";

// A rede na placa de vídeo, com WebGPU: um compute shader por convolução,
// todos enfileirados num único envio por foto. Tensores em ordem
// [canal][linha][coluna], em float32.
//
// Cada invocação calcula um bloco de 2 x 2 pixels para 8 canais de saída: os
// 16 pixels de entrada em volta ficam em registradores e cada peso lido serve a
// 4 pixels. Quando a camada tem max-pooling, o bloco 2 x 2 é exatamente a janela
// do pooling, e a invocação já grava só o máximo.

// Constantes de GPUBufferUsage e GPUMapMode (o TypeScript não declara os objetos globais).
const USO = { LER: 0x1, ORIGEM: 0x4, DESTINO: 0x8, UNIFORME: 0x40, ARMAZENAMENTO: 0x80 } as const;
const MAPEAR_LEITURA = 0x1;

/** Canais de saída por invocação (2 vec4). */
const BLOCO = 8;

/** Gera o shader já desenrolado para filtros K x K, com ou sem pooling. */
function shader(K: 1 | 3, pool: boolean) {
  const L = K + 1; // lado do recorte de entrada lido por invocação
  const pad = K >> 1;
  const linhas: string[] = [];
  for (let py = 0; py < L; py++)
    for (let px = 0; px < L; px++) linhas.push(`let p${py}${px} = ler(xb, y0 + ${py - pad}, x0 + ${px - pad});`);
  for (let j = 0; j < 2; j++) {
    linhas.push(`let wb${j} = ((g.z * 2u + ${j}u) * p.C + c) * ${K * K}u;`);
    for (let ky = 0; ky < K; ky++)
      for (let kx = 0; kx < K; kx++)
        linhas.push(
          `{ let v = w[wb${j} + ${ky * K + kx}u]; ` +
            `a${j}0 += p${ky}${kx} * v; a${j}1 += p${ky}${kx + 1} * v; a${j}2 += p${ky + 1}${kx} * v; a${j}3 += p${ky + 1}${kx + 1} * v; }`,
        );
  }
  const gravar = pool
    ? `let w2 = p.W / 2u; let n2 = w2 * (p.H / 2u); let q = g.y * w2 + g.x;
       gravar(o0, max(max(a00, a01), max(a02, a03)), n2, q);
       gravar(o0 + 4u, max(max(a10, a11), max(a12, a13)), n2, q);`
    : `let n = p.W * p.H; let q = u32(y0) * p.W + u32(x0);
       gravar(o0, a00, n, q); gravar(o0, a01, n, q + 1u); gravar(o0, a02, n, q + p.W); gravar(o0, a03, n, q + p.W + 1u);
       gravar(o0 + 4u, a10, n, q); gravar(o0 + 4u, a11, n, q + 1u); gravar(o0 + 4u, a12, n, q + p.W); gravar(o0 + 4u, a13, n, q + p.W + 1u);`;
  return /* wgsl */ `
struct Params { W: u32, H: u32, C: u32, O: u32, leaky: u32 }
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var<storage, read> x: array<f32>;
@group(0) @binding(2) var<storage, read> w: array<vec4f>;
@group(0) @binding(3) var<storage, read> b: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> y: array<f32>;

fn ler(base: u32, yy: i32, xx: i32) -> f32 {
  if (yy < 0 || xx < 0 || yy >= i32(p.H) || xx >= i32(p.W)) { return 0.0; }
  return x[base + u32(yy) * p.W + u32(xx)];
}
fn ativar(v: vec4f) -> vec4f {
  if (p.leaky == 0u) { return v; }
  return select(v * 0.1, v, v > vec4f(0.0));
}
fn gravar(o: u32, v: vec4f, n: u32, q: u32) {
  for (var i = 0u; i < 4u; i++) {
    if (o + i < p.O) { y[(o + i) * n + q] = v[i]; }
  }
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) g: vec3u) {
  let x0 = i32(g.x * 2u);
  let y0 = i32(g.y * 2u);
  if (x0 >= i32(p.W) || y0 >= i32(p.H)) { return; }
  let b0 = b[g.z * 2u];
  let b1 = b[g.z * 2u + 1u];
  var a00 = b0; var a01 = b0; var a02 = b0; var a03 = b0;
  var a10 = b1; var a11 = b1; var a12 = b1; var a13 = b1;
  for (var c = 0u; c < p.C; c++) {
    let xb = c * p.W * p.H;
    ${linhas.join("\n    ")}
  }
  a00 = ativar(a00); a01 = ativar(a01); a02 = ativar(a02); a03 = ativar(a03);
  a10 = ativar(a10); a11 = ativar(a11); a12 = ativar(a12); a13 = ativar(a13);
  let o0 = g.z * ${BLOCO}u;
  ${gravar}
}`;
}

interface Passo {
  pipeline: GPUComputePipeline;
  grupo: GPUBindGroup;
  n: [number, number, number];
}

/** Filtros [saída][entrada][tap] -> vec4 com 4 canais de saída por (bloco, entrada, tap). */
function reorganizar(w: Float32Array, O: number, C: number, KK: number) {
  const r = new Float32Array(Math.ceil(O / BLOCO) * BLOCO * C * KK);
  for (let o = 0; o < O; o++) {
    for (let c = 0; c < C; c++) {
      for (let t = 0; t < KK; t++) r[(((o >> 2) * C + c) * KK + t) * 4 + (o & 3)] = w[(o * C + c) * KK + t];
    }
  }
  return r;
}

export async function criarMotorWebGPU(rede: Rede): Promise<Motor> {
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpu) throw new Error("WebGPU indisponível");
  const adaptador = await gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adaptador) throw new Error("Nenhum adaptador WebGPU");
  const device = await adaptador.requestDevice();
  let perdido = false;
  device.lost.then(() => {
    perdido = true;
  });

  const man = rede.manifesto;
  const pipelines = new Map<string, Promise<GPUComputePipeline>>();
  const pipeline = (K: 1 | 3, pool: boolean) => {
    const chave = `${K}${pool}`;
    if (!pipelines.has(chave)) {
      pipelines.set(
        chave,
        device.createComputePipelineAsync({
          layout: "auto",
          compute: { module: device.createShaderModule({ code: shader(K, pool) }), entryPoint: "main" },
        }),
      );
    }
    return pipelines.get(chave)!;
  };

  const buffers: GPUBuffer[] = [];
  const criar = (bytes: number, uso: number) => {
    const b = device.createBuffer({ size: Math.max(16, Math.ceil(bytes / 4) * 4), usage: uso });
    buffers.push(b);
    return b;
  };
  const comDados = (dados: Float32Array | Uint32Array, uso: number) => {
    const b = criar(dados.byteLength, uso | USO.DESTINO);
    device.queue.writeBuffer(b, 0, dados);
    return b;
  };

  let lado = man.entrada;
  const entrada = criar(3 * lado * lado * 4, USO.ARMAZENAMENTO | USO.DESTINO);
  let atual = entrada;
  const passos: Passo[] = [];
  for (const [i, c] of man.camadas.entries()) {
    const ultima = i === man.camadas.length - 1;
    const vies = new Float32Array(Math.ceil(c.sai / BLOCO) * BLOCO);
    vies.set(rede.pesos[i].b);
    const ladoSaida = c.pool ? lado / 2 : lado;
    const saida = criar(c.sai * ladoSaida * ladoSaida * 4, USO.ARMAZENAMENTO | (ultima ? USO.ORIGEM : 0));
    const p = await pipeline(c.k as 1 | 3, c.pool);
    passos.push({
      pipeline: p,
      grupo: device.createBindGroup({
        layout: p.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: comDados(new Uint32Array([lado, lado, c.ent, c.sai, c.leaky ? 1 : 0, 0, 0, 0]), USO.UNIFORME) } },
          { binding: 1, resource: { buffer: atual } },
          { binding: 2, resource: { buffer: comDados(reorganizar(rede.pesos[i].w, c.sai, c.ent, c.k * c.k), USO.ARMAZENAMENTO) } },
          { binding: 3, resource: { buffer: comDados(vies, USO.ARMAZENAMENTO) } },
          { binding: 4, resource: { buffer: saida } },
        ],
      }),
      n: [Math.ceil(lado / 16), Math.ceil(lado / 16), Math.ceil(c.sai / BLOCO)],
    });
    atual = saida;
    lado = ladoSaida;
  }

  const nSaida = man.camadas[man.camadas.length - 1].sai * lado * lado;
  const leitura = criar(nSaida * 4, USO.LER | USO.DESTINO);
  const final = atual;
  let fila: Promise<unknown> = Promise.resolve();

  async function inferir(dados: Float32Array): Promise<Inferencia> {
    if (perdido) throw new Error("A placa de vídeo foi desconectada");
    const t0 = performance.now();
    device.queue.writeBuffer(entrada, 0, dados);
    const cmd = device.createCommandEncoder();
    const pass = cmd.beginComputePass();
    for (const p of passos) {
      pass.setPipeline(p.pipeline);
      pass.setBindGroup(0, p.grupo);
      pass.dispatchWorkgroups(...p.n);
    }
    pass.end();
    cmd.copyBufferToBuffer(final, 0, leitura, 0, nSaida * 4);
    device.queue.submit([cmd.finish()]);
    await leitura.mapAsync(MAPEAR_LEITURA);
    const logits = new Float32Array(leitura.getMappedRange().slice(0));
    leitura.unmap();
    return { logits, ms: performance.now() - t0 };
  }

  return {
    tipo: "gpu",
    // uma inferência por vez: o buffer de leitura é único
    rodar(dados) {
      const r = fila.then(() => inferir(dados));
      fila = r.catch(() => undefined);
      return r;
    },
    destruir() {
      for (const b of buffers) b.destroy();
      device.destroy();
    },
  };
}
