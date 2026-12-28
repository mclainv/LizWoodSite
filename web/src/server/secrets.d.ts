// Secrets, which cloudflare.config.ts doesn't declare: declaring one would make
// every deployment require it.
declare namespace Cloudflare {
  interface Env {
    /** The address that asks Cloudflare to build this site. Without it, publishing only saves the copy. */
    DEPLOY_HOOK?: string
  }
}
