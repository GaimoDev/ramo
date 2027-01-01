import type { Study, Topic } from '../domain.ts'
const sample = [
  [
    'Engenharia de Software',
    'O que é Engenharia de Software?',
    `**Engenharia de Software** é a área da tecnologia responsável por planejar, desenvolver, testar, implementar e manter sistemas, aplicativos e programas de computador de maneira organizada, eficiente e segura.

Ela vai muito além de simplesmente programar. Seu objetivo é criar soluções tecnológicas que resolvam problemas reais.

## O que faz um engenheiro de software?

- **Planejamento** — identifica problemas e necessidades dos usuários.
- **Arquitetura de software** — define como o sistema será estruturado.
- **Programação** — desenvolve códigos e funcionalidades.
- **Testes** — identifica erros e verifica a qualidade do sistema.
- **Segurança** — protege sistemas e informações.
- **Manutenção** — corrige problemas e implementa melhorias.

## Um exemplo prático

Imagine a criação de um aplicativo de banco digital. A engenharia de software está presente em todo o ciclo de desenvolvimento.

1. **Levantamento de requisitos** — definir o que o aplicativo precisa fazer.
2. **Planejamento e arquitetura** — organizar a estrutura do sistema.
3. **Desenvolvimento** — escrever o código do aplicativo.
4. **Testes e segurança** — verificar erros e proteger os dados.
5. **Publicação** — disponibilizar o aplicativo aos clientes.
6. **Manutenção e evolução** — corrigir erros e adicionar funcionalidades.

## O que se aprende na faculdade?

O bacharelado em Engenharia de Software geralmente dura quatro anos e aborda disciplinas como:

- Lógica de programação e algoritmos.
- Linguagens como Python, Java e JavaScript.
- Banco de dados.
- Matemática e estatística.
- Inteligência artificial.
- Arquitetura de sistemas.
- Segurança da informação.
- Computação em nuvem.
- Gestão de projetos.
- Qualidade de software.

## Onde é possível trabalhar?

| Área | Atuação |
| --- | --- |
| Front-end | Interfaces de sites e aplicativos |
| Back-end | Lógica interna dos sistemas |
| Full Stack | Front-end e back-end |
| Inteligência artificial | Sistemas inteligentes e automações |
| DevOps | Infraestrutura e automação |
| Cibersegurança | Proteção de sistemas digitais |
| Engenharia de dados | Processamento e organização de dados |
| Arquitetura de software | Estruturação de sistemas complexos |

## Programação e engenharia de software

A programação está concentrada na escrita de código. Já a engenharia de software envolve todo o processo de construção, funcionamento e evolução de um sistema. Na prática, essas atividades frequentemente se sobrepõem.`,
  ],
  [
    'Arquitetura de software',
    'Como organizar as partes do sistema?',
    `A arquitetura define como os componentes se comunicam e dividem responsabilidades.

## Exemplo de um banco digital

- A interface recebe o pedido de transferência.
- A camada de negócio verifica as regras.
- A camada de dados registra a operação.

Essas partes podem estar no mesmo programa. A separação permite trocar a interface sem precisar reescrever as regras de transferência.`,
  ],
  [
    'Banco de dados',
    'Como um banco de dados funciona?',
    `Um banco de dados organiza informações para que seja possível consultá-las e atualizá-las.

## Um exemplo de organização

Um aplicativo bancário pode ter tabelas para clientes, contas e movimentações. Cada conta guarda uma referência ao cliente responsável.

| Conta | Cliente | Saldo |
| --- | --- | --- |
| 101 | Luana | R$ 240 |
| 102 | Bruno | R$ 380 |

Para consultar contas com saldo acima de 300, você poderia usar SQL:

~~~sql
SELECT numero FROM contas WHERE saldo > 300;
~~~

O resultado seria a conta 102. Experimente explorar o que são tabelas, chaves e transações.`,
  ],
  [
    'Testes',
    'Como verificar a qualidade do software?',
    `Testes comparam o comportamento do sistema com o resultado esperado.

## Por onde começar?

Em uma transferência de R$ 20, verifique se uma conta perde R$ 20 e a outra recebe exatamente esse valor.

- Um **teste unitário** verifica uma regra em isolamento.
- Um **teste de integração** confere a interação entre componentes.
- Um **teste de ponta a ponta** percorre o fluxo usado pela pessoa.`,
  ],
  [
    'Onde é possível trabalhar?',
    'Que áreas posso seguir na carreira?',
    `A escolha da área depende dos problemas que você gosta de resolver.

## Três caminhos para experimentar

- **Front-end** para quem quer construir interfaces.
- **Back-end** para quem gosta de regras e integrações.
- **Engenharia de dados** para quem prefere trabalhar com grandes conjuntos de informações.

Construa uma pequena lista de tarefas. Experimente desenhar a tela, salvar informações e analisar os dados. Qual etapa despertou mais curiosidade?`,
  ],
]
export function example(): Study {
  const id = crypto.randomUUID()
  const topics: Topic[] = sample.map(([quote, question, answer], i) => ({
    id: i ? crypto.randomUUID() : id,
    parent: i ? id : null,
    question,
    answer,
    quote: i ? quote : '',
    title: [
      'Engenharia de Software',
      'Arquitetura de software',
      'Banco de dados',
      'Testes e qualidade',
      'Áreas de atuação',
    ][i],
    color: i,
    status: 'done',
    example: true,
    ...slot(i),
  }))
  return { id, title: topics[0].title, updated: Date.now(), current: id, topics }
}
function slot(i: number) {
  return i === 0 ? { x: 0, y: 0 } : { x: (i % 2 ? -1 : 1) * 180, y: (i < 3 ? -1 : 1) * 240 }
}
export function nextPosition(nodes: Topic[], parent: Topic) {
  const spots = parent.parent ? [] : [1, 2, 3, 4].map(slot)
  const dir = parent.x < 0 ? -1 : 1
  for (let step = 1; step <= nodes.length + 1; step++) {
    for (const side of [dir, -dir]) {
      spots.push({ x: parent.x + side * step * 366, y: parent.y })
      for (const sign of [-1, 1])
        spots.push({ x: parent.x + side * step * 366, y: parent.y + sign * 238 })
    }
    for (const sign of [-1, 1]) spots.push({ x: parent.x, y: parent.y + sign * step * 242 })
  }
  return spots.find((p) => nodes.every((n) => Math.abs(n.x - p.x) > 310 || Math.abs(n.y - p.y) > 215))!
}
export function layout(nodes: Topic[]) {
  const out: Topic[] = []
  for (const n of nodes) {
    const parent = out.find((x) => x.id === n.parent)
    out.push({ ...n, ...(parent ? nextPosition(out, parent) : slot(0)) })
  }
  return out
}
