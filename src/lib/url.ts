export interface ParsedUrl {
  protocol: string;
  hostname: string;
  port: string;
  path: string;
  href: string;
}

function isValidPort(port: string): boolean {
  return /^\d+$/.test(port) && Number(port) <= 65535;
}

/**
 * Minimal absolute-URL parser that does not depend on the WHATWG `URL` global
 * (k6's JS runtime has no global `URL`). Supports http(s) base URLs with
 * optional userinfo, port, path, query and hash. Returns null when the input is
 * not a well-formed absolute URL.
 */
export function parseUrl(raw: string): ParsedUrl | null {
  const input = raw.trim();
  if (input.length === 0) return null;

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(.*)$/.exec(input);
  if (!schemeMatch) return null;
  const protocol = `${schemeMatch[1].toLowerCase()}:`;
  const rest = schemeMatch[2];
  if (rest.length === 0) return null;

  const authorityEndMatch = /[/?#]/.exec(rest);
  const authorityEnd = authorityEndMatch ? authorityEndMatch.index : rest.length;
  let authority = rest.slice(0, authorityEnd);
  const path = rest.slice(authorityEnd);
  if (authority.length === 0 || /\s/.test(authority)) return null;

  let userinfo = '';
  const atIndex = authority.lastIndexOf('@');
  if (atIndex >= 0) {
    userinfo = authority.slice(0, atIndex);
    authority = authority.slice(atIndex + 1);
    if (authority.length === 0) return null;
  }

  let hostname: string;
  let port = '';
  if (authority.startsWith('[')) {
    const closeIndex = authority.indexOf(']');
    if (closeIndex === -1) return null;
    const inside = authority.slice(1, closeIndex);
    if (inside.length === 0 || !/^[0-9a-fA-F:.]+$/.test(inside)) return null;
    const after = authority.slice(closeIndex + 1);
    if (after.length > 0) {
      if (!after.startsWith(':')) return null;
      port = after.slice(1);
      if (!isValidPort(port)) return null;
    }
    hostname = `[${inside.toLowerCase()}]`;
  } else {
    const colonIndex = authority.indexOf(':');
    if (colonIndex !== authority.lastIndexOf(':')) return null;
    if (colonIndex >= 0) {
      port = authority.slice(colonIndex + 1);
      if (!isValidPort(port)) return null;
    }
    hostname = (colonIndex >= 0 ? authority.slice(0, colonIndex) : authority).toLowerCase();
    if (hostname.length === 0 || !/^[a-z0-9._~-]+$/.test(hostname)) return null;
  }

  if ((protocol === 'http:' && port === '80') || (protocol === 'https:' && port === '443')) {
    port = '';
  }

  const userinfoPrefix = userinfo ? `${userinfo}@` : '';
  const hostWithPort = port ? `${hostname}:${port}` : hostname;
  const href = `${protocol}//${userinfoPrefix}${hostWithPort}${path}`.replace(/\/+$/, '');

  return { protocol, hostname, port, path, href };
}
