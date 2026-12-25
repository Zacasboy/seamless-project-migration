import { createFileRoute } from "@tanstack/react-router";
import { Fill, LegalPage } from "@/components/LegalPage";
import { SITE, seo } from "@/lib/site";
import { reopenConsent } from "@/lib/consent";

export const Route = createFileRoute("/privacy-policy")({
  head: () =>
    seo({
      title: "Política de privacidade",
      description:
        "Como a Pallessiani trata os seus dados pessoais e utiliza cookies, segundo o RGPD.",
      path: "/privacy-policy",
    }),
  component: Page,
});

function Page() {
  const c = SITE.company;
  return (
    <LegalPage title="Política de privacidade">
      <h2>Quem é responsável pelos seus dados</h2>
      <p>
        <Fill v={c.legalName} label="Nome" />, NIF <Fill v={c.nif} label="NIF" />, com sede em{" "}
        <Fill v={c.address} label="Morada" />, <Fill v={c.postalCode} label="Código postal" />{" "}
        <Fill v={c.city} label="Localidade" />. Contacto para assuntos de privacidade:{" "}
        <Fill v={c.email} label="Email" />.
      </p>

      <h2>Que dados tratamos e para quê</h2>
      <ul>
        <li>
          <b>Conta</b>: email e palavra-passe, guardada de forma cifrada, para lhe dar acesso às
          suas encomendas. Se entrar com a Google, veja «Dados que recebemos da sua conta Google».
          Fundamento: execução do contrato.
        </li>
        <li>
          <b>Encomendas</b>: nome, telefone, morada, artigos, notas de entrega e NIF, se o indicar,
          para processar, entregar e faturar. Fundamento: execução do contrato e obrigações legais e
          fiscais.
        </li>
        <li>
          <b>Pedidos de ajuda e devoluções</b>: o que nos escrever e os vídeos e fotografias que
          juntar ao pedido, para lhe responder e tratar devoluções e garantias. Os vídeos e as
          fotografias ficam num espaço privado do Supabase e só servem para tratar o pedido.
          Fundamento: execução do contrato e obrigações legais.
        </li>
        <li>
          <b>Estatísticas da loja</b>: páginas visitadas, ações na loja, como ir para o carrinho ou
          encomendar, origem da visita, tipo de dispositivo e país. Não guardamos o endereço IP nem
          ligamos estes dados à sua conta. Fundamento: interesse legítimo em melhorar a loja.
        </li>
      </ul>
      <p>
        Não enviamos newsletters nem publicidade por email. Os emails que recebe são sobre a sua
        conta e as suas encomendas.
      </p>

      <h2 id="google">Dados que recebemos da sua conta Google</h2>
      <p>
        Entrar com a Google é opcional: também pode criar conta com email e palavra-passe. Se
        escolher «Continuar com Google» em {SITE.name}, tratamos os seus dados da Google assim:
      </p>
      <ul>
        <li>
          <b>O que recebemos</b>: o seu nome, o endereço de email, a fotografia de perfil e o
          identificador da sua conta Google. Não recebemos a sua palavra-passe da Google nem temos
          acesso ao seu Gmail, contactos, calendário ou ficheiros.
        </li>
        <li>
          <b>Para que servem</b>: o email e o identificador servem para criar a sua conta na loja,
          reconhecê-lo quando volta a entrar e enviar-lhe emails sobre a conta e as encomendas. O
          nome fica no seu perfil de cliente. A fotografia fica apenas no registo de entrada e não a
          mostramos na loja.
        </li>
        <li>
          <b>Onde ficam guardados</b>: na base de dados da loja, alojada na Supabase, com acesso
          limitado a si e à administração da loja.
        </li>
        <li>
          <b>Com quem os partilhamos</b>: não vendemos os dados recebidos da Google, não os usamos
          para publicidade nem para treinar modelos de inteligência artificial. Só os tratam os
          serviços de que a loja precisa para funcionar, indicados em «Com quem partilhamos».
        </li>
        <li>
          <b>Como os apagar</b>: escreva para <Fill v={c.email} label="Email" /> a pedir que
          apaguemos a conta. Apagamos os dados recebidos da Google no prazo de um mês, exceto o que
          a lei obrigue a conservar nas faturas. Pode também retirar o acesso da loja em{" "}
          <a
            href="https://myaccount.google.com/connections"
            target="_blank"
            rel="noopener noreferrer"
          >
            myaccount.google.com/connections
          </a>
          ; isso impede novas entradas com a Google, mas não apaga a conta na loja.
        </li>
      </ul>
      <p>
        O uso que fazemos da informação recebida das APIs da Google cumpre a{" "}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
        >
          Política de Dados do Utilizador dos Serviços de API da Google
        </a>
        , incluindo os requisitos de utilização limitada.
      </p>

      <h2>Durante quanto tempo</h2>
      <p>
        Dados da conta: até nos pedir para a apagar, por email. Dados de encomendas e faturação:
        durante o prazo legal de conservação de documentos fiscais, de 10 anos, mesmo que apague a
        conta. As estatísticas não o identificam e servem para comparar a loja ao longo do tempo.
      </p>

      <h2>Com quem partilhamos</h2>
      <p>Não vendemos dados pessoais. Para a loja funcionar, recebem dados:</p>
      <ul>
        <li>
          <b>Fornecedores dos artigos</b>: nome, morada e telefone, para lhe enviarem a encomenda
          diretamente. Compramos sobretudo através da AliExpress e também da CJDropshipping e da
          Printful. Os vendedores podem estar fora da União Europeia, nomeadamente na China, que não
          tem uma decisão de adequação da Comissão Europeia. Esta transferência é necessária para
          cumprir o contrato consigo.
        </li>
        <li>
          <b>Transportadoras e alfândega</b>: nome, morada, telefone e conteúdo da encomenda, para a
          entrega. Se a entrega for nos Estados Unidos, estes dados são tratados também nesse país,
          porque é necessário para cumprir o contrato consigo.
        </li>
        <li>
          <b>Stripe</b>: email, artigos e dados de pagamento, com possível transferência para os
          EUA. Os dados do cartão vão diretamente para a Stripe.
        </li>
        <li>
          <b>Supabase e Vercel</b>: base de dados e alojamento da loja, com servidores em Londres,
          no Reino Unido, país com decisão de adequação da Comissão Europeia.
        </li>
        <li>
          <b>Cloudflare</b>: endereço IP e dados técnicos do navegador, ao entrar, criar conta ou
          recuperar a palavra-passe, para distinguir pessoas de robôs (Turnstile). Pode haver
          transferência para os EUA.
        </li>
        <li>
          <b>Google</b>: envio e receção de emails (Gmail), entrada com conta Google, se a usar, e,
          só se aceitar, Google Analytics. Pode haver transferência para os EUA, ao abrigo do EU-US
          Data Privacy Framework.
        </li>
      </ul>
      <p>
        Algumas fotografias dos artigos são carregadas dos servidores dos fornecedores, que recebem
        assim o seu endereço IP. A ligação para seguir a encomenda pode abrir o site da
        transportadora ou o 17TRACK, com o número de seguimento.
      </p>

      <h2 id="cookies">Cookies</h2>
      <p>
        Usamos armazenamento necessário para o carrinho, a sessão e a sua escolha de cookies.
        Cookies de análise (Google Analytics, com IP anonimizado) só são ativados se os aceitar.{" "}
        <button type="button" onClick={reopenConsent} className="underline underline-offset-4">
          Alterar a minha escolha de cookies
        </button>
        .
      </p>

      <h2>Os seus direitos</h2>
      <p>
        Pode pedir acesso, retificação, apagamento, limitação, portabilidade ou opor-se ao
        tratamento através de <Fill v={c.email} label="Email" />. Respondemos no prazo de um mês.
        Pode também apresentar reclamação à{" "}
        <a href="https://www.cnpd.pt" target="_blank" rel="noopener noreferrer">
          Comissão Nacional de Proteção de Dados
        </a>
        .
      </p>

      <h2>Segurança</h2>
      <p>
        As ligações são cifradas (HTTPS), as palavras-passe nunca são guardadas em texto e o acesso
        aos dados é limitado por regras na base de dados: cada cliente só vê as suas encomendas.
      </p>
    </LegalPage>
  );
}
