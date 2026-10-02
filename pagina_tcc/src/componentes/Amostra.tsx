// Amostra de legenda: um pedaço de "asfalto" com a marca exatamente como ela
// aparece sobre as fotos. Decorativa; o texto ao lado dá o significado.
export type TipoAmostra = "carro" | "vaga" | "ocupada" | "livre" | "erro" | "sugestao";

export function Amostra({ tipo }: { tipo: TipoAmostra }) {
  return (
    <svg viewBox="0 0 28 18" className="h-[18px] w-7 shrink-0" aria-hidden="true">
      <rect width="28" height="18" rx="3" style={{ fill: "#2a2f33" }} />
      {tipo === "carro" && (
        <rect x="6" y="3.5" width="16" height="11" style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 2 }} />
      )}
      {tipo === "vaga" && (
        <rect x="6" y="3.5" width="16" height="11" style={{ fill: "none", stroke: "var(--vaga)", strokeWidth: 2 }} />
      )}
      {tipo === "ocupada" && (
        <rect
          x="6"
          y="3.5"
          width="16"
          height="11"
          style={{ fill: "rgb(255 77 61 / 0.42)", stroke: "var(--ocupada)", strokeWidth: 2 }}
        />
      )}
      {tipo === "livre" && (
        <rect
          x="6"
          y="3.5"
          width="16"
          height="11"
          style={{ fill: "rgb(43 212 106 / 0.14)", stroke: "var(--livre)", strokeWidth: 2, strokeDasharray: "4 2.5" }}
        />
      )}
      {tipo === "sugestao" && (
        <rect
          x="6"
          y="3.5"
          width="16"
          height="11"
          style={{ fill: "rgb(255 198 26 / 0.12)", stroke: "var(--vaga)", strokeWidth: 1.75, strokeDasharray: "3.5 2.5" }}
        />
      )}
      {tipo === "erro" && (
        <>
          <circle cx="14" cy="9" r="6.5" style={{ fill: "#fff" }} />
          <path d="M11.2 6.2 16.8 11.8 M16.8 6.2 11.2 11.8" style={{ stroke: "#15191c", strokeWidth: 1.8, strokeLinecap: "round" }} />
        </>
      )}
    </svg>
  );
}
