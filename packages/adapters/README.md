<div align="center">

# AbacatePay Adapters

Utilitários oficiais da **AbacatePay** para construir **adapters de Webhooks** de forma **consistente**, **segura** e **totalmente tipada**, independentemente do framework.

O [`@abacatepay/adapters`](https://www.npmjs.com/package/@abacatepay/adapters) é um pacote **framework-agnostic**, pensado para quem cria integrações (Fastify, Hono, Express, NestJS, Elysia, Supabase, etc.) e quer **eliminar duplicação**, manter **DX alta** e centralizar a lógica de domínio dos webhooks.

<img src="https://res.cloudinary.com/dkok1obj5/image/upload/v1767631413/avo_clhmaf.png" width="100%" alt="AbacatePay Open Source"/>

Este pacote **não lida com HTTP**. Ele cuida apenas do que é comum a todos os adapters:
verificação de assinatura, validação do payload e dispatch de eventos.

Você pode encontrar a documentação completa de Webhooks [aqui](https://docs.abacatepay.com/pages/webhooks).

## Instalação

Use com o seu *package manager* favorito:

</div>

```bash
bun add @abacatepay/adapters
# ou
pnpm add @abacatepay/adapters
# ou
npm install @abacatepay/adapters
```

<div align="center">

Nenhuma dependência de framework é necessária.
O pacote depende apenas dos tipos oficiais da AbacatePay.

## Importação
</div>

```ts
import {
	receive,
	dispatch,
} from '@abacatepay/adapters/webhooks';
```
<div align="center">

## Uso básico

O fluxo padrão de um webhook é sempre o mesmo:
</div>

1. Receber o body bruto
2. Verificar a assinatura
3. Validar e parsear o evento
4. Disparar o handler correto

```ts
const received = receive(
	{
		raw: rawBody, // o corpo como chegou, antes de qualquer JSON.parse
		webhookSecret: query.webhookSecret,
		header: (name) => headers[name],
	},
	process.env.ABACATEPAY_WEBHOOK_SECRET,
);

if (!received.ok) {
	return respond(received.status, { error: received.error });
}

await dispatch(received.data, {
	onPayload({ event }) {
		console.log('Evento recebido:', event);
	},
    onPayoutCompleted({ data }) {
        console.log(data.withdraw.id);
    },
    onTransparentCompleted({ data }) {
        console.log(data.transparent.id, data.transparent.amount);
    },
    onSubscriptionPaymentFailed({ data }) {
        console.log(data.subscription.id, data.installmentNumber);
    },
});
```

<div align="center">

O `receive` aceita os dois formatos de entrega: o antigo (`?webhookSecret=` e `X-Webhook-Signature`) e o [Standard Webhooks](https://www.standardwebhooks.com), usado nos webhooks criados a partir de 01/03/2027. O evento chega igual nos dois.

Nota, caso exista algum handler para o evento específico, ele será usado, caso contrário, o handler `onPayload` será usado.

Feito com 🥑 pela equipe AbacatePay<br/>
Open source, de verdade.
</div>
