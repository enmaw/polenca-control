import { PaginaPublica } from "@/components/PaginaPublica";

export const metadata = {
  title: "Termos",
  description: "Regras simples de uso do Polenca Control.",
  alternates: { canonical: "/termos" },
  robots: { index: true, follow: true },
};

export default function Termos() {
  return (
    <PaginaPublica titulo="Termos" ctaFixo={{ href: "/", label: "Entrar no Polenca" }}>
      <div className="mt-5 space-y-4 text-[15px] font-semibold leading-relaxed text-[var(--muted)]">
        <p>O Polenca Control é uma ferramenta pessoal de organização, oferecida como está. Confira valores e compromissos importantes antes de decidir só por ele — ele não é banco, contador nem médico.</p>
        <p>Você é responsável pela sua conta e pela sua senha. Não tente acessar conta ou dado de outra pessoa, sobrecarregar o serviço, burlar limite de pedidos ou usar o app pra guardar conteúdo ilegal. Conta usada pra abuso pode ser limitada ou encerrada, com aviso quando der.</p>
        <p>Seu conteúdo é seu. O app só guarda e mostra de volta pra você, do jeito descrito na <a href="/privacidade" className="font-bold text-[var(--ink)] underline decoration-dotted underline-offset-4">Privacidade</a>.</p>
        <p>O acesso pode mudar ou parar pra manutenção e segurança. Mudança grande nestes termos aparece dentro do app antes de valer. Você pode excluir sua conta em Ajustes quando quiser; excluir apaga os dados da conta, e os backups somem no prazo da Privacidade.</p>
        <p>Problema, dúvida ou relato de segurança: canal em <a href="/reportar" className="font-bold text-[var(--ink)] underline decoration-dotted underline-offset-4">Reportar problema</a>. Nunca manda senha nem código de acesso por lá.</p>
      </div>
    </PaginaPublica>
  );
}
