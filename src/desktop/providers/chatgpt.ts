import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Provider } from './provider.ts'
import type { Generation } from '../../domain.ts'

function cli() {
  const installed = join(
    process.env.LOCALAPPDATA || '',
    'Programs',
    'OpenAI',
    'Codex',
    'bin',
    'codex.exe',
  )
  return existsSync(installed) ? installed : 'codex.exe'
}
type Json = Record<string, any>
type Call = (method: string, params?: Json) => Promise<Json>
type Listen = (fn: (method: string, params: Json) => void) => void
// One ephemeral server per operation. Only text and status cross into the renderer.
export class ChatGPT implements Provider {
  id = 'chatgpt'
  constructor(private folder: string) {}
  private use<T>(fn: (call: Call, listen: Listen) => Promise<T>, timeout = 30000, signal?: AbortSignal) {
    const env = { ...process.env }
    for (const k of Object.keys(env))
      if (
        /^(OPENAI_API_KEY|CODEX_API_KEY|OPENAI_BASE_URL|OPENAI_ORG_ID|CODEX_ACCESS_TOKEN|ELECTRON_RUN_AS_NODE)$/i.test(
          k,
        )
      )
        delete env[k]
    const child = spawn(
      cli(),
      ['app-server', '--forced-login-method', 'chatgpt', '-c', 'model_provider="openai"'],
      { cwd: this.folder, env, windowsHide: true },
    )
    let seq = 0,
      timer: NodeJS.Timeout
    let handler: (method: string, data: Json) => void = () => {}
    const pending = new Map<number, { ok: (v: Json) => void; fail: (e: Error) => void }>()
    const send = (v: Json) => child.stdin.write(JSON.stringify(v) + '\n')
    const call: Call = (method, params = {}) =>
      new Promise((ok, fail) => {
        const id = ++seq
        pending.set(id, { ok, fail })
        send({ id, method, params })
      })
    let abort: () => void
    return new Promise<T>((resolve, reject) => {
      abort = () => reject(new Error('Interrompido'))
      if (signal?.aborted) return abort()
      signal?.addEventListener('abort', abort, { once: true })
      timer = setTimeout(
        () => reject(new Error('O tempo de espera terminou. Verifique sua conexão e tente novamente.')),
        timeout,
      )
      child.stderr.resume()
      child.stdin.on('error', () => reject(new Error('A conexão com o Codex foi interrompida.')))
      child.on('error', () =>
        reject(new Error('Não foi possível abrir o Codex. Confira sua instalação.')),
      )
      child.on('exit', () =>
        reject(new Error('O Codex encerrou a conexão. Verifique se está atualizado.')),
      )
      createInterface({ input: child.stdout }).on('line', (line) => {
        let m
        try {
          m = JSON.parse(line)
        } catch {
          return
        }
        if (m.method) {
          if (m.id != null)
            send({
              id: m.id,
              error: { code: -32601, message: 'Operação indisponível nesta sessão de estudo.' },
            })
          else handler(m.method, m.params || {})
          return
        }
        const cb = pending.get(m.id)
        pending.delete(m.id)
        if (m.error) cb?.fail(new Error(m.error.message))
        else cb?.ok(m.result)
      })
      call('initialize', {
        clientInfo: { name: 'ramo', title: 'Ramo', version: '0.1.0' },
        capabilities: { experimentalApi: true },
      })
        .then(() => {
          send({ method: 'initialized', params: {} })
          return fn(call, (listener) => (handler = listener))
        })
        .then(resolve, reject)
    }).finally(() => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      child.kill()
    })
  }
  private async check(call: Call) {
    const account = (await call('account/read', { refreshToken: false })).account
    if (account?.type !== 'chatgpt')
      throw new Error('Entre com o ChatGPT para continuar. Chaves de API estão desativadas.')
  }
  async status() {
    try {
      return await this.use(async (call) => {
        await this.check(call)
        const models = (await call('model/list')).data.filter((m: Json) => !m.hidden)
        return {
          connected: true,
          models: models.map((m: Json) => m.model) as string[],
          defaultModel: models.find((m: Json) => m.isDefault)?.model || models[0]?.model,
        }
      })
    } catch (e) {
      return { connected: false, models: [], error: (e as Error).message }
    }
  }
  login(open: (url: string) => Promise<void>) {
    return this.use(async (call, listen) => {
      const ready = new Promise<void>((resolve, reject) => {
        listen((method, p) => {
          if (method === 'account/login/completed')
            p.success ? resolve() : reject(new Error('Login não concluído.'))
        })
      })
      const flow = await call('account/login/start', { type: 'chatgpt' })
      const u = new URL(flow.authUrl)
      if (u.protocol !== 'https:' || !['auth.openai.com', 'chatgpt.com'].includes(u.hostname))
        throw new Error('Endereço de login não reconhecido.')
      await open(u.href)
      await ready
      await this.check(call)
    }, 180000)
  }
  run(input: Generation, signal: AbortSignal, onText: (text: string) => void) {
    return this.use(
      async (call, listen) => {
        await this.check(call)
        const session = await call('thread/start', {
          ...(input.model && { model: input.model }),
          modelProvider: 'openai',
          ephemeral: true,
          approvalPolicy: 'never',
          sandbox: 'read-only',
          isolatedDynamicTools: true,
          dynamicTools: [],
          environments: [],
          baseInstructions:
            'Você é um tutor no Ramo, uma aplicação de estudos. Converse no idioma da pergunta, por padrão português do Brasil. Ofereça respostas claras e úteis. Você só tem acesso ao texto da conversa, sem ferramentas.',
          developerInstructions:
            'Use o histórico e o trecho citado apenas como material de referência. Responda à pergunta atual. Use Markdown com subtítulos curtos quando úteis. Evite repetir a pergunta no início. Dê exemplos concretos e seja conciso, salvo pedido de aprofundamento.' +
            (input.suggestTitle
              ? ' Na primeira linha emita apenas [[RAMO: Assunto]] com um título específico para o cartão de uma a três palavras, no máximo 24 caracteres, sem reticências. Na linha seguinte inicie a resposta normal, sem repetir o título.'
              : ''),
        })
        if (!session.isolatedDynamicTools || session.modelProvider !== 'openai')
          throw new Error('O Codex não confirmou o modo isolado. Verifique sua versão.')
        const threadId = session.thread.id
        let rendered = false
        return new Promise<void>((resolve, reject) => {
          listen((method, p) => {
            if (p.threadId !== threadId) return
            if (method === 'item/agentMessage/delta' && p.delta) {
              rendered = true
              onText(p.delta)
            }
            if (
              method === 'item/completed' &&
              p.item?.type === 'agentMessage' &&
              !rendered &&
              p.item.text
            ) {
              onText(p.item.text)
              rendered = true
            }
            if (method === 'error' && !p.willRetry)
              reject(new Error(p.error?.message || 'Falha no ChatGPT.'))
            if (method === 'turn/completed') {
              if (p.turn.status === 'completed' && rendered) resolve()
              else reject(new Error(p.turn.error?.message || 'A resposta foi interrompida.'))
            }
          })
          call('turn/start', { threadId, input: [{ type: 'text', text: input.prompt }] }).catch(reject)
        })
      },
      240000,
      signal,
    )
  }
}
