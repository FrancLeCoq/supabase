// Le bot charge supabase-js depuis jsr : ici, le faux client.
export async function resolve(s,c,n){ if(s.startsWith('jsr:')) return {url:new URL('./supabase.mjs',import.meta.url).href,shortCircuit:true}; return n(s,c) }
