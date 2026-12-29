// Pede sugestões à função /api/ai com o login da conta. Só manda o resumo anônimo do Painel.
import { supabase, supabaseReady } from './supabase.js'

export async function requestSuggestions(summary) {
  const sb = await supabaseReady
  const { data } = sb ? await (supabase ?? sb).auth.getSession() : { data: null }
  const token = data?.session?.access_token
  if (!token) throw new Error('Entre na conta para usar as sugestões da IA.')
  let res
  try {
    res = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ summary }) })
  } catch {
    throw new Error('Sem conexão com o servidor.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'A IA não respondeu. Tente de novo em alguns minutos.')
  return body
}
