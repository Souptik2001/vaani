// Server-only extension points. Keep a separate registry per merchant.
export class Commerce {
  #handlers = new Map();
  constructor(adapter) {
    this.adapter = adapter;
  }
  register(event, handler) {
    if (typeof handler !== "function")
      throw new TypeError("Expected a hook function");
    if (!this.#handlers.has(event)) this.#handlers.set(event, []);
    this.#handlers.get(event).push(handler);
    return this;
  }
  addFilter(name, fn) {
    return this.register(name, fn);
  }
  addAction(name, fn) {
    return this.register(name, fn);
  }
  async apply(name, data, context) {
    for (const callback of this.#handlers.get(name) || []) {
      const timeout = new Promise((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Hook timed out")),
          2000,
        );
        timer.unref?.();
      });
      const result = await Promise.race([
        Promise.resolve(callback(data, context)),
        timeout,
      ]);
      if (name === "checkout.validate" && result !== true) return result;
      if (name !== "checkout.validate" && name !== "order.created")
        data = result;
    }
    return name === "checkout.validate" ? true : data;
  }
  async emit(name, event) {
    return this.apply(name, Object.freeze(event), {}).catch(() => false);
  }
}
export function httpAdapter(base, token) {
  async function request(path, data) {
    const res = await fetch(base + path, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4500),
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (!res.ok)
      throw new Error("Retailer request failed (" + res.status + ")");
    return res.json();
  }
  return {
    account: (body) => request("/account", body),
    search: (query) => request("/products?query=" + encodeURIComponent(query)),
    get: (sku) => request("/products/" + encodeURIComponent(sku)),
    order: (body) => request("/orders", body),
  };
}
