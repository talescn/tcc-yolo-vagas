import { Abertura } from "@/componentes/Abertura";
import { BaseTeorica } from "@/componentes/BaseTeorica";
import { ComoFunciona } from "@/componentes/ComoFunciona";
import { Decoreba } from "@/componentes/Decoreba";
import { Ficha } from "@/componentes/Ficha";
import { Navegacao } from "@/componentes/Navegacao";
import { Numeros } from "@/componentes/Numeros";
import { Problema } from "@/componentes/Problema";
import { Resultados } from "@/componentes/Resultados";
import { Rodape } from "@/componentes/Rodape";
import { TesteVoce } from "@/componentes/TesteVoce";

export default function App() {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:font-bold focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <Navegacao />
      {/* alvo do link de pular: recebe foco por script, não é um controle */}
      <main id="conteudo" tabIndex={-1} className="focus:outline-none">
        <Abertura />
        <Numeros />
        <Ficha />
        <Problema />
        <ComoFunciona />
        <Decoreba />
        <Resultados />
        <TesteVoce />
        <BaseTeorica />
      </main>
      <Rodape />
    </>
  );
}
