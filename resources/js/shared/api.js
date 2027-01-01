const el = document.getElementById('app');
const read = (key) => {
    try {
        return JSON.parse(el?.dataset[key] || 'null') || {};
    } catch {
        return {};
    }
};

export const page = el?.dataset.page || 'home';
export const slug = el?.dataset.slug || '';
export const release = read('release');
export const portal = read('portal');
/** Копії до першого малювання: React прибирає вміст #app. */
export const legal = { ...document.getElementById('legal')?.dataset };
export const article = JSON.parse(document.getElementById('article')?.textContent || 'null');
export const languages = ['uk', 'ru', 'en'];
export const tokenKey = 'failoria.session';
export const deviceKey = 'failoria.device';
export const maxModMb = Math.max(1, Math.min(256, Number(portal.mod_max_mb || 256)));
export const allowNsfw = portal.allow_nsfw_mods !== false;

export function stored(key, fallback = null) {
    try {
        return localStorage.getItem(key) ?? fallback;
    } catch {
        return fallback;
    }
}

export function store(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {
        /* приватний режим: працюємо без пам’яті */
    }
}

export const readNsfw = () => allowNsfw && stored('failoria.show18') === '1';
export const writeNsfw = (on) => store('failoria.show18', on ? '1' : '0');
export const token = () => sessionStorage.getItem(tokenKey);

export async function request(url, method = 'GET', data) {
    const headers = { Accept: 'application/json' };
    if (token()) headers.Authorization = 'Bearer ' + token();
    const csrf = document.querySelector('meta[name=csrf-token]')?.content;
    if (csrf && method !== 'GET') headers['X-CSRF-TOKEN'] = csrf;
    const zip = data instanceof File;
    const form = data instanceof FormData;
    const raw = data instanceof Blob && !zip;
    if (zip && data.size > maxModMb * 1048576) throw Object.assign(Error('413'), { status: 413 });
    if (data && !form) headers['Content-Type'] = zip ? 'application/zip' : raw ? 'application/octet-stream' : 'application/json';
    const result = await fetch(url, {
        method,
        headers,
        cache: 'no-store',
        body: zip || form || raw ? data : data ? JSON.stringify(data) : undefined,
    });
    if (result.status === 401 && headers.Authorization && method === 'GET' && !url.endsWith('/me')) {
        // Вхід скінчився: відкриті сторінки читаємо як гість.
        sessionStorage.removeItem(tokenKey);
        return request(url);
    }
    if (!result.ok) {
        const info = await result.json().catch(() => null);
        throw Object.assign(Error(String(result.status)), { status: result.status, info: info?.message || '' });
    }
    return result.status === 204 ? null : result.json();
}

export const api = (path, method, data) => request('/api/failoria/' + path, method, data);

export async function download(url, name) {
    const result = await fetch(url, { headers: { Authorization: 'Bearer ' + token() }, cache: 'no-store' });
    if (!result.ok) throw Object.assign(Error(String(result.status)), { status: result.status });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await result.blob());
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
