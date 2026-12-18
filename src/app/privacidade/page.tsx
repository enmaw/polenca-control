import { PaginaPublica } from "@/components/PaginaPublica";

export const metadata = {
  title: "Privacidade",
  description: "Como o Polenca Control guarda seus dados.",
  alternates: { canonical: "/privacidade" },
  robots: { index: true, follow: true },
};

export default function Privacidade() {
  return (
    <PaginaPublica titulo="Privacidade" ctaFixo={{ href: "/", label: "Entrar no Polenca" }}>
      <div className="mt-5 space-y-4 text-[15px] font-semibold leading-relaxed text-[var(--muted)]">
        <p>O Polenca Control guarda o que você registra pra organizar seu dia: conta (nome e e-mail), tarefas, hábitos, humor, finanças, notas e o resto que você mesmo coloca. Sem isso o app não funciona — é a base do tratamento (execução do serviço que você pediu, LGPD art. 7º, V).</p>
        <p>Não tem anúncio, não vende dado e não usa seu registro pra treinar IA. Contagem de visitas, se um dia ligar, fica só nas páginas públicas, sem cookie e sem dado pessoal — e este texto muda junto.</p>
        <p>Seus dados ficam no servidor e o app precisa de internet — não guarda cópia no aparelho, além do rascunho de uma sessão de foco em andamento, que sair da conta apaga. A sessão fica em cookie essencial de login, por isso não tem banner de aceite.</p>
        <p>Quem processa por trás: Vercel (hospedagem), Supabase (conta e banco), Cloudflare (verificação anti-robô, quando ligada), o serviço de push do seu navegador (recebe o título do lembrete) e, se configurados, o armazenamento do backup cifrado e o contador de limite de pedidos — esses dois sem ler seu conteúdo.</p>
        <p>Segurança: senha guardada como hash, sessão em cookie protegido no servidor, cada conta só enxerga o próprio dado, alerta de login estranho e backup semanal cifrado guardando até 12 cópias. Dado de conta excluída sai dos backups em até cerca de 12 semanas.</p>
        <p>Seus direitos (LGPD art. 18): confirmar, acessar, corrigir, pedir cópia, apagar e saber com quem foi compartilhado. Correção e exclusão você faz direto em Ajustes; o resto pede pelo canal em <a href="/reportar" className="font-bold text-[var(--ink)] underline decoration-dotted underline-offset-4">Reportar problema</a>, que também é o canal pra falar de privacidade e segurança. Pedido de cópia ou exclusão pode pedir confirmação de identidade antes, pra não entregar dado pra outra pessoa.</p>
        <p>Se acontecer incidente de segurança com risco pra você, o aviso vai pelo e-mail da conta e dentro do app, com o que aconteceu e o que fazer.</p>
      </div>
    </PaginaPublica>
  );
}
