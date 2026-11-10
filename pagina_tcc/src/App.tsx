import { Deck, type DefTela } from "@/apresentacao/deck";
import { Trilho } from "@/apresentacao/Trilho";
import { AoVivo } from "@/telas/AoVivo";
import { BaseTeorica, RedeETreino } from "@/telas/Apendice";
import { Arquitetura } from "@/telas/Arquitetura";
import { Capa } from "@/telas/Capa";
import { ComoDecide } from "@/telas/ComoDecide";
import { Conclusao } from "@/telas/Conclusao";
import { Descoberta } from "@/telas/Descoberta";
import { Diagnostico } from "@/telas/Diagnostico";
import { Enganou } from "@/telas/Enganou";
import { Problema } from "@/telas/Problema";
import { ResultadoFinal } from "@/telas/ResultadoFinal";
import { UsoReal } from "@/telas/UsoReal";

// A ordem das telas é a ordem da fala: o problema, o sistema, o erro que virou
// método, o resultado e a rede rodando ao vivo. O `id` de cada uma é o mesmo da
// <Tela> correspondente.
const TELAS: DefTela[] = [
  { id: "capa", marca: "1", rotulo: "Capa" },
  { id: "problema", marca: "2", rotulo: "O problema" },
  { id: "arquitetura", marca: "3", rotulo: "A arquitetura" },
  { id: "como-decide", marca: "4", rotulo: "Como o sistema decide" },
  { id: "enganou", marca: "5", rotulo: "O resultado que enganou" },
  { id: "diagnostico", marca: "6", rotulo: "Diagnóstico e correções" },
  { id: "descoberta", marca: "7", rotulo: "A descoberta" },
  { id: "resultado", marca: "8", rotulo: "O resultado final" },
  { id: "uso-real", marca: "9", rotulo: "No uso real" },
  { id: "ao-vivo", marca: "10", rotulo: "Ao vivo" },
  { id: "conclusao", marca: "11", rotulo: "Conclusão" },
  { id: "base-teorica", marca: "A", rotulo: "Apêndice: base teórica", apendice: true },
  { id: "rede-e-treino", marca: "B", rotulo: "Apêndice: a rede e o treino", apendice: true },
];

export default function App() {
  return (
    <Deck telas={TELAS}>
      <a
        href="#problema"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-primary focus:px-4 focus:py-3 focus:font-bold focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <Trilho />
      <main>
        <Capa />
        <Problema />
        <Arquitetura />
        <ComoDecide />
        <Enganou />
        <Diagnostico />
        <Descoberta />
        <ResultadoFinal />
        <UsoReal />
        <AoVivo />
        <Conclusao />
        <BaseTeorica />
        <RedeETreino />
      </main>
    </Deck>
  );
}
