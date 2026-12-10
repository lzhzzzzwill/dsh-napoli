// @author willzh
import { inWorkspace } from './roster.js';

const NAME = /^[a-z0-9][a-z0-9._/-]{0,127}$/i;
const field = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export function createSkillLibrary(ctx, world) {
  const usage = new Map();
  const pending = new Map();
  const reading = new Map();

  // Only completed loads and host-injected skill messages count as use.
  const record = (name, actor) => {
    if (typeof name !== 'string' || !NAME.test(name)) return;
    const cwd = actor.cwd ?? null;
    const key = JSON.stringify([cwd, name]);
    usage.delete(key);
    usage.set(key, { name, cwd, actor: actor.name, at: Date.now() });
    if (usage.size > 300) usage.delete(usage.keys().next().value);
  };

  function observe(actor, event) {
    const data = event.data;
    if (event.type === 'user/message' && data?.source?.kind === 'skill-invocation' && data.source.form === 'instructions') {
      record(data.source.name, actor);
    }
    if (event.type === 'tool/call' && data?.name === 'skill' && data.callId) {
      try {
        const name = (typeof data.arguments === 'string' ? JSON.parse(data.arguments) : data.arguments)?.name;
        if (typeof name !== 'string' || !NAME.test(name)) return;
        if (!pending.has(actor.id)) pending.set(actor.id, new Map());
        pending.get(actor.id).set(data.callId, name);
      } catch { /* An invalid tool argument is not a skill load. */ }
    }
    if (event.type === 'tool/result') {
      const calls = pending.get(actor.id);
      const id = data?.message?.source?.callId;
      if (calls?.has(id)) {
        if (!data.message.isError && !data.error) record(calls.get(id), actor);
        calls.delete(id);
        if (!calls.size) pending.delete(actor.id);
      }
    }
    if (event.type === 'turn/end') pending.delete(actor.id);
  }

  async function discover(cwd) {
    try {
      const service = ctx.get?.('skills');
      const options = { cwd: cwd ?? undefined, signal: AbortSignal.timeout(6000) };
      if (typeof service?.snapshot === 'function') return await service.snapshot(options);
      if (typeof service?.list === 'function') return { skills: await service.list(options), complete: null };
      return { unavailable: true };
    } catch {
      return { failed: true };
    }
  }

  async function report(cwd) {
    const empty = status => ({ scope: cwd, status, items: [], recentAt: null });
    // Only the current or a live workspace may supply a directory to the registry.
    if (cwd && cwd !== world.live?.workspace && !Object.values(world.live?.agents ?? {}).some(a => a.cwd === cwd))
      return empty('unknown-scope');
    if (!reading.has(cwd)) reading.set(cwd, discover(cwd).finally(() => reading.delete(cwd)));
    const catalog = await reading.get(cwd);
    if (catalog.unavailable) return empty('unavailable');
    if (!Array.isArray(catalog.skills)) return empty('error');
    const recent = new Map();
    let recentAt = null;
    for (const item of usage.values()) {
      if (!cwd || inWorkspace(item.cwd, cwd)) recentAt = item.at;
      if (cwd ? inWorkspace(item.cwd, cwd) : !item.cwd) recent.set(item.name, item);
    }
    const items = catalog.skills.filter(skill => typeof skill?.name === 'string' && NAME.test(skill.name)).map(skill => {
      const last = recent.get(skill.name);
      const dependencies = Array.isArray(skill.dependencies)
        ? skill.dependencies.map(value => field(value, 100)).filter(Boolean).slice(0, 12) : [];
      return {
        name: skill.name, description: field(skill.description, 650), whenToUse: field(skill.whenToUse, 650),
        source: field(skill.source, 80), provider: field(skill.provider, 100),
        model: typeof skill.invocation?.modelInvocable === 'boolean' ? skill.invocation.modelInvocable : null,
        user: typeof skill.invocation?.userInvocable === 'boolean' ? skill.invocation.userInvocable : null,
        dependencies, lastUsedAt: last?.at ?? null, actor: last?.actor ?? null,
      };
    });
    return { scope: cwd, status: catalog.complete === false ? 'partial' : 'ready', items, recentAt };
  }

  return { report, observe, forget: id => pending.delete(id) };
}
