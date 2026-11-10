import { Tela, Titulo } from "@/apresentacao/Tela";
import { Termo } from "@/componentes/Termo";
import { PRIMEIRA_VERSAO } from "@/dados/resultados";

// A virada da história, e a única tela em amarelo de placa de advertência:
// o primeiro número parecia ótimo, o segundo mostrou que ele não valia.
export function Enganou() {
  return (
    <Tela id="enganou" tom="advertencia">
      <div className="grid gap-9">
        <Titulo de="enganou" className="palco:text-[5.75rem]">
          O resultado que enganou
        </Titulo>

        <div className="grid gap-8 palco:grid-cols-2 palco:gap-10">
          <div className="baia grid gap-3 pb-2">
            <p className="text-xl leading-tight font-bold">Nas mesmas câmeras do treino, em dias de outro clima</p>
            <p className="numero text-[5.5rem] sm:text-[8rem] palco:text-[11.5rem]">{PRIMEIRA_VERSAO.mapMesmasCameras}</p>
            <p className="text-xl leading-snug">de mAP na primeira versão. Parecia pronto.</p>
          </div>
          <div className="baia queda grid gap-3 pb-2">
            <p className="text-xl leading-tight font-bold">Numa câmera que a rede nunca viu</p>
            <p className="numero text-[5.5rem] sm:text-[8rem] palco:text-[11.5rem]">{PRIMEIRA_VERSAO.revocacaoCameraNova}</p>
            <p className="text-xl leading-snug">das vagas ocupadas encontradas (revocação).</p>
          </div>
        </div>

        <p className="max-w-[62rem] text-2xl leading-snug font-semibold">
          As câmeras do <Termo>PKLot</Termo> são fixas: cada vaga cai sempre nos mesmos pixels. Em vez de aprender o que é um carro, a
          rede decorou onde as vagas ficam. É o aprendizado por atalho descrito por Geirhos et al. (2020).
        </p>
      </div>
    </Tela>
  );
}
