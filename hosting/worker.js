// Serves the live site (dist/) on Cloudflare. Its only job besides serving
// files: send www.floydcreativeak.com to floydcreativeak.com, like GitHub Pages did.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
