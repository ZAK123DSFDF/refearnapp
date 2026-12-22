/** @jsxImportSource react */
import {
  Container,
  ShieldCheck,
  Terminal,
  Globe,
  Lock,
  Database,
  Info,
} from "lucide-react";

export default function DockerCaddySetup() {
  return (
    <section
      id="docker-caddy-setup"
      className="mb-24 scroll-mt-20 px-4 md:px-0"
    >
      <div className="mb-4 flex items-center gap-2 font-bold tracking-tighter text-indigo-600 uppercase">
        <Container size={20} />
        <span>Recommended Deployment</span>
      </div>
      <h2 className="mb-4 text-2xl leading-tight font-bold text-slate-900 md:text-3xl">
        Self-Hosting with Docker &amp; Caddy
      </h2>
      <p className="mb-10 text-sm leading-relaxed text-slate-600 md:text-base">
        Run the dashboard directly on any VPS with Docker Compose and{" "}
        <strong>Caddy</strong>. Verified custom domains and platform subdomains
        automatically receive Let&apos;s Encrypt SSL certificates on the first
        HTTPS request &mdash; no manual reverse-proxy configuration required.
      </p>

      <div className="space-y-12">
        {/* Step 1: Prerequisites */}
        <div className="relative border-l-2 border-slate-200 pl-6 md:pl-8">
          <div className="absolute top-0 -left-2.25 h-4 w-4 rounded-full border-4 border-white bg-indigo-600 shadow-sm" />
          <h3 className="mb-3 text-lg font-bold text-slate-900 md:text-xl">
            1. VPS &amp; DNS Prerequisites
          </h3>
          <ul className="space-y-2 text-sm text-slate-600 md:text-base">
            <li>
              &bull; Install <strong>Docker</strong> and{" "}
              <strong>Docker Compose v2.24+</strong> on your VPS.
            </li>
            <li>
              &bull; Open ports <strong>80</strong> and <strong>443</strong>{" "}
              (TCP, plus optional <code>443/udp</code> for HTTP/3). Keep port{" "}
              <strong>3000 closed</strong>.
            </li>
            <li>
              &bull; Point your domain&apos;s <strong>A record</strong> to your
              VPS IPv4 address. If using Cloudflare, set Proxy status to{" "}
              <strong>DNS only (grey cloud)</strong> so Caddy handles SSL
              directly.
            </li>
          </ul>
        </div>

        {/* Step 2: Configure .env */}
        <div className="relative border-l-2 border-slate-200 pl-6 md:pl-8">
          <div className="absolute top-0 -left-2.25 h-4 w-4 rounded-full border-4 border-white bg-slate-300" />
          <h3 className="mb-3 text-lg font-bold text-slate-900 md:text-xl">
            2. Configure <code>.env</code>
          </h3>
          <p className="mb-4 text-sm text-slate-600 md:text-base">
            Add all required keys from the{" "}
            <a
              href="#env-variables"
              className="font-bold text-indigo-600 underline"
            >
              Env Variables
            </a>{" "}
            section along with these Docker &amp; Caddy values:
          </p>
          <div className="overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs text-indigo-300 md:text-sm">
            <pre className="whitespace-pre">{`NEXT_PUBLIC_SELF_HOSTED=true
NEXT_PUBLIC_APP_DOMAIN=yourdomain.com
NEXT_PUBLIC_BASE_URL=https://yourdomain.com
NEXT_PUBLIC_VPS_IP=203.0.113.10
NEXT_PUBLIC_CNAME_TARGET=yourdomain.com
ACME_EMAIL=admin@yourdomain.com

# Optional (can be left empty)
NEXT_PUBLIC_RESERVED_SUBDOMAINS=
NEXT_PUBLIC_REDIRECTION_URL=


# Use IPv4 Pooler URL for Supabase (e.g. port 6543)
DATABASE_URL=postgresql://user:password@host:6543/postgres`}</pre>
          </div>
          <div className="mt-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <Info size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <p>
              Do <strong>not</strong> set{" "}
              <code>SELF_HOSTED_SKIP_DNS_CHECK=true</code> in production &mdash;
              it is only for local testing or proxied/manual setups.
            </p>
          </div>
        </div>

        {/* Step 3: Start Stack */}
        <div className="relative border-l-2 border-slate-200 pl-6 md:pl-8">
          <div className="absolute top-0 -left-2.25 h-4 w-4 rounded-full border-4 border-white bg-slate-300" />
          <h3 className="mb-3 text-lg font-bold text-slate-900 md:text-xl">
            3. Build &amp; Launch
          </h3>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-800">
                <Globe size={16} className="text-indigo-500" />
                With an external database (Supabase, Neon, RDS)
              </p>
              <div className="rounded-lg bg-slate-900 p-3 font-mono text-xs text-emerald-400 md:text-sm">
                docker compose up -d --build
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-800">
                <Database size={16} className="text-indigo-500" />
                With built-in Docker PostgreSQL
              </p>
              <p className="mb-3 text-xs text-slate-600">
                Set{" "}
                <code>
                  DATABASE_URL=postgresql://postgres:yourpassword@postgres:5432/refearnapp
                </code>{" "}
                (plus matching <code>POSTGRES_USER</code>,{" "}
                <code>POSTGRES_PASSWORD</code>, and <code>POSTGRES_DB</code>) in{" "}
                <code>.env</code>, then run:
              </p>
              <div className="rounded-lg bg-slate-900 p-3 font-mono text-xs text-emerald-400 md:text-sm">
                docker compose --profile db up -d --build
              </div>
            </div>
          </div>
        </div>

        {/* Step 4: How Custom Domains Work */}
        <div className="relative border-l-2 border-slate-200 pl-6 md:pl-8">
          <div className="absolute top-0 -left-2.25 h-4 w-4 rounded-full border-4 border-white bg-emerald-500 shadow-sm" />
          <h3 className="mb-3 text-lg font-bold text-slate-900 md:text-xl">
            4. Automatic SSL &amp; Security
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-bold text-emerald-900">
                <ShieldCheck size={16} className="text-emerald-600" />
                Real DNS Verification
              </p>
              <p className="text-xs leading-relaxed text-emerald-900/80">
                Clicking <strong>Verify DNS</strong> checks apex <code>A</code>{" "}
                records against <code>NEXT_PUBLIC_VPS_IP</code> and subdomain{" "}
                <code>CNAME</code> records against{" "}
                <code>NEXT_PUBLIC_CNAME_TARGET</code>.
              </p>
            </div>
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-bold text-indigo-900">
                <Lock size={16} className="text-indigo-600" />
                On-Demand TLS Protection
              </p>
              <p className="text-xs leading-relaxed text-indigo-900/80">
                Caddy verifies every host against{" "}
                <code>/api/internal/check-domain</code> over the private Docker
                network before issuing SSL. Public requests to{" "}
                <code>/api/internal/*</code> are blocked with <code>403</code>.
              </p>
            </div>
          </div>
        </div>

        {/* Step 5: Local Testing */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 md:p-6">
          <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-slate-900">
            <Terminal size={18} className="text-indigo-500" />
            Local Testing (No VPS Required)
          </h3>
          <p className="mb-4 text-xs leading-relaxed text-slate-600 md:text-sm">
            Copy your dev env vars to <code>.env.docker</code> (gitignored), add{" "}
            <code>ENV_FILE=.env.docker</code>, set{" "}
            <code>NEXT_PUBLIC_BASE_URL=http://localhost:8080</code> and{" "}
            <code>NEXT_PUBLIC_VPS_IP=127.0.0.1</code>, then start with the local
            override:
          </p>
          <div className="mb-4 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-indigo-300">
            docker compose --env-file .env.docker -f docker-compose.yml -f
            docker-compose.local.yml up -d --build
          </div>
          <p className="text-xs text-slate-600">
            Test custom domains in <strong>Manage Domains</strong> using{" "}
            <code>demo.lvh.me</code> (resolves to <code>127.0.0.1</code> with a
            valid TLD &mdash; <code>.localhost</code> is rejected by TLD
            validation), then visit <code>http://demo.lvh.me:8080</code>.
          </p>
        </div>
        {/* Caddy Operations */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 md:p-5">
          <p className="mb-2 font-bold text-slate-800">
            Caddy Config &amp; Useful Commands
          </p>
          <p className="mb-3">
            Production config lives at <code>docker/Caddyfile</code> (local
            testing uses <code>docker/Caddyfile.local</code>).
          </p>
          <div className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-indigo-300">
            <pre className="whitespace-pre">{`# Watch SSL issuance & proxy logs
        docker compose logs -f caddy

        # Reload Caddy after editing docker/Caddyfile
        docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile`}</pre>
          </div>
        </div>
      </div>
    </section>
  );
}
