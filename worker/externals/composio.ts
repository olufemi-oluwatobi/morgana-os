// Composio, over its REST API. It knows nothing about Gmail or any other app: that is each external's job.
// From Kawarimi, with news (Composio's triggers) added so accounts don't have to be checked all day.
import { ExternalError } from './external';

const BASE = 'https://backend.composio.dev/api/v3.1';
export interface Connected { id: string; status: string; label: string }

export class Composio {
  private versions: Record<string, string> = {};
  constructor(private key?: string) {}
  get ready() { return !!this.key; }

  private async req(method: string, path: string, body?: unknown): Promise<any> {
    if (!this.key) throw new ExternalError('Accounts can’t be connected until the Composio key is set.', true);
    const res = await fetch(BASE + path, { method, headers: { 'x-api-key': this.key, 'content-type': 'application/json', accept: 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
    const text = await res.text(); let data: any = null;
    try { data = JSON.parse(text); } catch { /* keep the text */ }
    if (!res.ok) { const why = data?.error?.message ?? data?.message ?? data?.error ?? text.slice(0, 200); throw new ExternalError(`Composio ${path.split('?')[0]}: ${res.status} ${typeof why === 'string' ? why : JSON.stringify(why)}`, res.status === 401 || res.status === 403 || res.status === 404); }
    return data;
  }

  /** The sign-in settings for an app: the project's own if it has some, else new ones on Composio's shared sign-in. */
  async signIn(toolkit: string): Promise<string> {
    const l = await this.req('GET', `/auth_configs?toolkit_slug=${toolkit}&limit=10`), had = (l.items ?? []).find((c: any) => (c.toolkit?.slug ?? '').toLowerCase() === toolkit && c.status !== 'DISABLED');
    if (had?.id) return had.id;
    const made = await this.req('POST', '/auth_configs', { toolkit: { slug: toolkit }, auth_config: { type: 'use_composio_managed_auth' } }), id = made.auth_config?.id ?? made.id;
    if (!id) throw new ExternalError('Composio gave no sign-in settings.');
    return id;
  }
  async link(config: string, user: string, back: string): Promise<string> { return (await this.req('POST', '/connected_accounts/link', { auth_config_id: config, user_id: user, callback_url: back })).redirect_url; }
  async accounts(user: string, toolkit: string): Promise<Connected[]> {
    const l = await this.req('GET', `/connected_accounts?user_ids=${encodeURIComponent(user)}&toolkit_slugs=${toolkit}&limit=50`);
    // never trust the filter alone: another person's account must not slip in
    return (l.items ?? []).filter((a: any) => (!a.user_id || a.user_id === user) && (!a.toolkit?.slug || a.toolkit.slug.toLowerCase() === toolkit)).map((a: any) => ({ id: a.id, status: String(a.status ?? '').toUpperCase(), label: a.data?.email ?? '' }));
  }
  async forget(account: string): Promise<void> { await this.req('DELETE', `/connected_accounts/${encodeURIComponent(account)}`); }

  /** Uses one of an app's tools. If Composio wants the tool's version, it is looked up and the call made again. */
  async use(tool: string, account: string, user: string, args: Record<string, unknown>): Promise<any> {
    const body: Record<string, unknown> = { connected_account_id: account, user_id: user, arguments: args };
    if (this.versions[tool]) body.version = this.versions[tool];
    let r: any;
    try { r = await this.req('POST', `/tools/execute/${tool}`, body); }
    catch (e) {
      if (!(e instanceof ExternalError) || !/version/i.test(e.message) || body.version) throw e;
      const t = await this.req('GET', `/tools/${tool}`); body.version = this.versions[tool] = t.version ?? t.available_versions?.[0] ?? '';
      if (!body.version) throw e;
      r = await this.req('POST', `/tools/execute/${tool}`, body);
    }
    if (r?.successful === false) throw new ExternalError(`${tool}: ${r.error ?? 'failed'}`, /expired|revoked|invalid_grant|unauthori[sz]ed/i.test(String(r.error)));
    return r?.data?.response_data ?? r?.data ?? r;
  }

  /** Asks to be told about something in one account. Returns the watch's id, to stop it later. */
  async watch(slug: string, account: string, config: Record<string, unknown>): Promise<string> { return (await this.req('POST', `/trigger_instances/${slug}/upsert`, { connected_account_id: account, trigger_config: config })).trigger_id; }
  async unwatch(id: string): Promise<void> { await this.req('DELETE', `/trigger_instances/manage/${encodeURIComponent(id)}`); }

  /** Has news sent to `url`, and returns the secret it will be signed with. Null if this project sends its news elsewhere. */
  async listenAt(url: string): Promise<string | null> {
    const had = ((await this.req('GET', '/webhook_subscriptions')).items ?? [])[0];
    if (had) return had.webhook_url === url ? had.secret ?? null : null;
    return (await this.req('POST', '/webhook_subscriptions', { webhook_url: url, enabled_events: ['composio.trigger.message', 'composio.connected_account.expired'], version: 'V3' })).secret ?? null;
  }
}
