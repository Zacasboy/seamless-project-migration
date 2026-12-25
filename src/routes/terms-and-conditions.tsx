import { createFileRoute, Link } from "@tanstack/react-router";
import { Fill, LegalPage } from "@/components/LegalPage";
import { euro } from "@/lib/cart";
import { DELIVERY_MAX_DAYS, SHIPPING_COST } from "@/lib/shipping";
import { SITE, companyLine, seo } from "@/lib/site";

export const Route = createFileRoute("/terms-and-conditions")({
  head: () =>
    seo({
      title: "Termos e condições",
      description:
        "Condições de venda da Pallessiani: encomendas, preços, entregas, devoluções e resolução de litígios.",
      path: "/terms-and-conditions",
    }),
  component: Page,
});

function Page() {
  const c = SITE.company;
  return (
    <LegalPage title="Termos e condições">
      <h2>Identificação do vendedor</h2>
      <p>
        <Fill v={c.legalName} label="Nome" />, NIF <Fill v={c.nif} label="NIF" />,{" "}
        <Fill v={c.address} label="Morada" />, <Fill v={c.postalCode} label="Código postal" />{" "}
        <Fill v={c.city} label="Localidade" />. Email <Fill v={c.email} label="Email" />, telefone{" "}
        <Fill v={c.phone} label="Telefone" />.
      </p>

      <h2>Como funciona a loja</h2>
      <p>
        A {SITE.name} não tem armazém próprio. Escolhemos os artigos e, depois de a sua encomenda
        estar paga, compramo-los a fornecedores externos, que os enviam diretamente para a sua
        morada. O fornecedor pode estar fora da União Europeia, nomeadamente na China. O contrato é
        sempre connosco: somos nós que respondemos pela entrega, pelas devoluções e pela garantia.
      </p>

      <h2>Encomendas e disponibilidade</h2>
      <p>
        Para encomendar precisa de uma conta. Antes de registar a encomenda, a loja confirma com o
        fornecedor que cada artigo existe na cor, no tamanho e na quantidade que pediu. Se estiver
        esgotado, ou se o fornecedor não responder, a encomenda não é aceite e nada é cobrado. Se
        abrir o pagamento mais de 15 minutos depois de encomendar, confirmamos o stock outra vez.
      </p>
      <p>
        Esta confirmação não reserva o artigo, que ainda pode esgotar antes de o comprarmos ao
        fornecedor. Se isso acontecer, avisamos e devolvemos o valor desse artigo. Se não restar
        nenhum artigo para enviar, devolvemos também os portes.
      </p>
      <p>
        Recebe uma referência no fim da compra e pode acompanhar a encomenda em{" "}
        <Link to="/account">A minha conta</Link>.
      </p>

      <h2>Preços e portes</h2>
      <p>
        Os preços estão em euros e incluem IVA nas entregas em Portugal. Nas entregas fora da União
        Europeia não há IVA. Aplica-se o preço em vigor no momento em que envia a encomenda. Cada
        encomenda tem portes fixos, conforme o país de entrega, que aparecem no total antes de
        pagar: em Portugal são {euro(SHIPPING_COST)}, com IVA incluído.
      </p>
      <p>
        Em Portugal, o total que paga na loja é o valor final. Se lhe pedirem mais algum valor na
        entrega, por exemplo por causa da alfândega, contacte-nos antes de pagar para resolvermos.
        Nos Estados Unidos, a encomenda paga à chegada direitos de importação e a taxa da
        transportadora. Esses valores não estão incluídos no total da loja, são pagos por si à
        transportadora e não passam por nós.
      </p>

      <h2>Pagamento</h2>
      <p>
        O pagamento é feito na página segura da Stripe, com os métodos aí indicados. Quando o
        pagamento online não estiver disponível, combinamos consigo o pagamento antes do envio. Não
        recebemos nem guardamos os dados do seu cartão.
      </p>

      <h2 id="entrega">Entrega</h2>
      <p>
        Entregamos em Portugal (continente, Madeira e Açores) e nos Estados Unidos (os 50 estados e
        Washington D.C.). O prazo máximo é de {DELIVERY_MAX_DAYS} dias a contar da data da
        encomenda. Pelas estimativas dos fornecedores, o transporte para Portugal demora em geral
        entre uma e quatro semanas. Artigos da mesma encomenda podem chegar em embalagens e dias
        diferentes.
      </p>
      <p>
        Quando a encomenda é enviada, recebe um email com a transportadora e o número de seguimento,
        se existir. Esses dados ficam também em A minha conta.
      </p>
      <p>
        Se a encomenda não chegar no prazo, contacte-nos. Pode dar-nos um prazo adicional adequado
        ou, se este não for cumprido, desistir da compra e receber tudo o que pagou. Se a encomenda
        se perder ou se danificar no transporte, a responsabilidade é nossa até a receber.
      </p>

      <h2 id="devolucoes">Devoluções: 14 dias para desistir</h2>
      <p>
        Pode desistir da compra no prazo de 14 dias a contar do dia em que recebe o último artigo da
        encomenda, sem indicar motivo, nos termos do Decreto-Lei n.º 24/2014.
      </p>
      <ol>
        <li>
          <b>Avise-nos</b> em <Link to="/account">A minha conta</Link>, na encomenda, com a opção
          «Desistir da compra». Não tem de dar motivo nem enviar vídeo, e recebe a confirmação por
          email. Também pode escrever para <a href={`mailto:${c.email}`}>{c.email}</a>, com a
          referência da encomenda. O modelo abaixo é opcional.
        </li>
        <li>
          <b>Envie os artigos</b> no prazo de 14 dias depois de nos avisar, para {c.legalName},{" "}
          {companyLine()}. Não os envie para a morada do remetente que vem na embalagem.
        </li>
        <li>
          <b>Devolvemos o dinheiro</b> no prazo de 14 dias depois do seu aviso, incluindo os portes
          que pagou, se devolver a encomenda completa. Usamos o mesmo método de pagamento. Podemos
          esperar até recebermos os artigos ou a prova de que os enviou. Nos Estados Unidos, os
          direitos de importação e a taxa da transportadora não passaram por nós, por isso não estão
          incluídos neste reembolso.
        </li>
      </ol>
      <p>
        O custo de envio da devolução é pago por si, exceto se o artigo tiver defeito ou não for o
        que encomendou. Pode experimentar os artigos como faria numa loja. Se tiverem sinais de uso
        para além disso, podemos descontar a perda de valor.
      </p>
      <p>
        <b>Modelo de aviso:</b> «Para {c.legalName}, {c.email}: comunico que desisto da compra dos
        seguintes artigos: [artigos]. Encomenda [referência], recebida em [data]. Nome: [nome].
        Morada: [morada]. Data: [data].»
      </p>

      <h2 id="problemas">Artigo com defeito, errado ou diferente</h2>
      <p>
        Em <Link to="/account">A minha conta</Link>, abra a encomenda e escolha «Artigo com defeito
        ou errado». Pedimos um vídeo da abertura da embalagem, que nos ajuda a resolver mais
        depressa. Se não o tiver, pode enviar o pedido na mesma. Também pode escrever para{" "}
        <a href={`mailto:${c.email}`}>{c.email}</a>. Não tem de contactar o fornecedor nem de pagar
        o envio da devolução.
      </p>
      <ul>
        <li>
          Se o problema aparecer nos primeiros 30 dias depois da entrega, pode pedir logo a
          substituição do artigo ou o seu dinheiro de volta.
        </li>
        <li>
          Depois disso, tem direito à reparação ou à substituição sem custos, em regra no prazo de
          30 dias. Se não for possível ou não resolver, pode pedir uma redução do preço ou a
          devolução do dinheiro.
        </li>
        <li>
          A garantia legal é de três anos a contar da entrega, nos termos do Decreto-Lei n.º
          84/2021.
        </li>
      </ul>

      <h2>Resolução de litígios</h2>
      <p>
        Fale primeiro connosco, para tentarmos resolver. Em caso de litígio pode recorrer à entidade
        de resolução alternativa de litígios de consumo{" "}
        <a href={SITE.ral.url} target="_blank" rel="noopener noreferrer">
          {SITE.ral.name}
        </a>
        . Tem também à disposição o{" "}
        <a href={SITE.complaintsBookUrl} target="_blank" rel="noopener noreferrer">
          Livro de Reclamações Eletrónico
        </a>
        .
      </p>

      <h2>Dados pessoais</h2>
      <p>
        O tratamento dos seus dados segue a nossa{" "}
        <Link to="/privacy-policy">política de privacidade</Link>.
      </p>
    </LegalPage>
  );
}
