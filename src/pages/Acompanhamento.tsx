import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Flame, Heart, LineChart, Target, TrendingDown } from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { memberLoginHref } from "@/lib/member-community";
import { RADAR_FAVORITES_HREF } from "@/lib/radar-favorites";
import type { RadarCatalogData } from "@/lib/radar-routes";
import { useRadarBase } from "@/lib/radar-base";
import { SiteHeader, SiteFooter, SectionHeading, BikeMedia } from "@/components/site/site-ui";
import { DailyPriceChart } from "@/components/radar/DailyPriceChart";
import { radarUseLine, shortDiagnosis } from "@/lib/radar-rankings";
import { BikeSearchCombobox } from "@/components/radar/BikeSearchCombobox";
import { useRadarFavorites } from "@/hooks/use-radar-favorites";
import { PriceAlertDialog } from "@/components/radar/PriceAlertDialog";
import { RadarBikeCard } from "@/components/radar/RadarBikeCard";
import { ArchivedHistorySection, parseArchived } from "@/components/radar/ArchivedHistorySection";
import { formatBRL, formatDateBR } from "@/lib/price-tracker";
import { trackRadar } from "@/lib/radar-analytics";
import { normalizeText } from "@/lib/price-daily";
import {
  buildHighlights,
  buildRadarEntries,
  buildSummary,
  CHIP_LABEL,
  matchesChips,
  searchEntries,
  SORT_LABEL,
  sortEntries,
  type ChipKey,
  type RadarBike,
  type RadarEntry,
  type SortKey,
} from "@/lib/radar-rankings";

const CHIPS: ChipKey[] = ["lowest", "recent_drop", "under_5k", "5k_8k", "over_8k"];
const SORTS: SortKey[] = ["relevance", "opportunity", "drop", "price", "name"];
const INITIAL_CATALOG_SIZE = 12;

const Acompanhamento = ({ initial }: { initial: RadarCatalogData }) => {
  const base = useRadarBase();
  const favorites = useRadarFavorites();
  const navigate = useNavigate();
  const requestedFavorites = useRouterState({
    select: state => new URLSearchParams(state.location.searchStr).get("favoritos") === "1",
  });
  const favoritesOnly = favorites.enabled && requestedFavorites;
  const setFavoritesOnly = (selected: boolean) => {
    const search: Record<string, string | number> = Object.fromEntries(new URLSearchParams(window.location.search));
    if (selected) search.favoritos = 1;
    else delete search.favoritos;
    void navigate({ to: base, search: search as never, hash: "todas" });
  };
  const [alertEntry, setAlertEntry] = useState<RadarEntry | null>(null);
  // Dados reais vêm do loader (SSR + hidratação); sem segunda chamada no cliente.
  const bikes = useMemo<RadarBike[]>(
    () => (initial.ok ? (initial.bikes as unknown as RadarBike[]).map(b => {
      const editorial = initial.catalog.find(c => c.bikeId === b.id);
      const autonomy = editorial?.autonomy?.match(/(\d{1,4})\s*km/i);
      const capacity = editorial?.capacity?.match(/^(\d)\s*pessoas?/i);
       return { ...b, image: b.image || editorial?.image || null,
        autonomyKm: b.autonomyKm || (autonomy ? Number(autonomy[1]) : null), capacity: b.capacity || (capacity ? Number(capacity[1]) : null), category: editorial?.category || b.category || null };
    }) : []),
    [initial],
  );
  const error = !initial.ok;
  // Histórico arquivado: sem oferta atual, fora dos rankings e dos indicadores.
  const archived = useMemo(
    () => parseArchived(initial.ok ? ((initial.archived as unknown[]) ?? []) : []),
    [initial],
  );
  const [query, setQuery] = useState("");
   const [sort, setSort] = useState<SortKey>("relevance");
  const [chip, setChip] = useState<ChipKey | null>(null);
  const [category, setCategory] = useState("");
  const [visibleCount, setVisibleCount] = useState(INITIAL_CATALOG_SIZE);
  const catalogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    trackRadar("radar_viewed");
  }, []);

  const entries = useMemo(() => buildRadarEntries(bikes ?? [], "all"), [bikes]);
  const relevantEntries = useMemo(() => sortEntries(entries, "relevance"), [entries]);
  const categories = useMemo(() => [...new Set(entries.map(e => e.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "pt-BR")), [entries]);
  const highlights = useMemo(() => buildHighlights(entries), [entries]);
  const summary = useMemo(() => buildSummary(entries), [entries]);

  const filtered = useMemo(() => {
    const bySearch = searchEntries(entries, query);
    const byChips = bySearch.filter((e) => matchesChips(e, chip ? [chip] : []) && (!category || normalizeText(e.category ?? "") === normalizeText(category)));
    return sortEntries(favoritesOnly ? byChips.filter(e => favorites.savedIds.has(e.id)) : byChips, sort);
  }, [entries, query, chip, sort, category, favoritesOnly, favorites.savedIds]);

  const visibleEntries = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  useEffect(() => {
    setVisibleCount(INITIAL_CATALOG_SIZE);
  }, [query, chip, sort, category, favoritesOnly]);

  const trackingSince = useMemo(() => {
    const dates = entries.map((e) => e.firstObservedAt).filter(Boolean) as string[];
    return dates.length ? dates.sort()[0] : null;
  }, [entries]);

   const featured = initial.ok && initial.relevanceAvailable ? relevantEntries[0] ?? null : null;

  const toggleChip = (next: ChipKey) => { setCategory(""); setChip((prev) => prev === next ? null : next); };

  const blocks = [
    { title: "Menores preços atuais", icon: Flame, list: highlights.lowestPrices },
    { title: "Maiores quedas recentes", icon: TrendingDown, list: highlights.biggestDrops },
    { title: "No menor preço registrado até agora", icon: Target, list: highlights.atMin },
  ].filter((b) => b.list.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <section className="entry-hero">
          <picture>
            <source media="(max-width: 767px)" type="image/avif" srcSet="/vitale-hero-radar-2026-mobile-20260929.avif" width={600} height={909} />
        <source media="(max-width: 767px)" srcSet="/vitale-hero-radar-2026-mobile.webp" width={600} height={909} />
            <source media="(max-width: 1400px)" type="image/avif" srcSet="/vitale-hero-radar-2026-1280-20260929.avif" width={1280} height={720} />
        <source media="(max-width: 1400px)" srcSet="/vitale-hero-radar-2026-1280.webp" width={1280} height={720} />
            <img src="/vitale-hero-radar-2026.webp" width={1672} height={941} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          </picture>
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/90 to-ink/40 max-md:bg-gradient-to-t max-md:from-ink max-md:via-ink/60 max-md:to-ink/10" aria-hidden="true" />
          <div className="responsive-container entry-hero-inner">
            <p className="entry-eyebrow">RADAR DE PREÇOS</p>
            <h1 className="entry-h1">
              Veja se hoje é um bom momento para <span className="text-mint">comprar sua bike elétrica</span>
            </h1>
            <p className="entry-lead">
              Registramos os preços das bikes elétricas acompanhadas e comparamos o valor atual com o histórico real de cada modelo.
            </p>
          </div>
        </section>
        <div className="responsive-container relative z-10 -mt-16 md:-mt-20">
          <div className="grid gap-4 rounded-2xl bg-card p-4 shadow-xl ring-1 ring-line md:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-end">
              <div className="max-w-xl text-foreground">
                <BikeSearchCombobox
                  entries={relevantEntries}
                  loading={false}
                  query={query}
                  onQueryChange={setQuery}
                  onSeeAll={() => catalogRef.current?.scrollIntoView({ behavior: "smooth" })}
                />
              </div>
              {!error && entries.length > 0 && (
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { k: "Modelos com histórico", v: String(summary.tracked + archived.length) },
                    { k: "No menor preço registrado", v: String(summary.atLowest) },
                    { k: "Maior queda recente", v: summary.biggestDropPct === null ? "—" : `${Math.abs(summary.biggestDropPct).toFixed(1).replace(".", ",")}%` },
                  ].map((i) => (
                    <div key={i.k} className="rounded-xl bg-surface p-4 text-card-foreground">
                      <dd className="text-2xl font-extrabold text-ink">{i.v}</dd>
                      <dt className="text-sm text-muted-foreground">{i.k}</dt>
                    </div>
                  ))}
                </dl>
              )}
              {trackingSince && (
                <p className="text-sm text-muted-foreground lg:col-span-2">Histórico registrado desde {formatDateBR(trackingSince)}.</p>
              )}
          </div>
        </div>

        {!error && featured && (
          <section aria-labelledby="destaque" className="responsive-container pt-10">
            <SectionHeading id="destaque" title="Destaque do Radar" />
            <div className="mt-5 grid items-stretch gap-6 rounded-3xl border border-line bg-card p-5 md:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className="grid h-full items-stretch gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <BikeMedia src={featured.image} name={featured.name} className="h-56 rounded-2xl sm:h-full" eager />
                <div className="flex min-w-0 flex-col">
                  <h3 className="mt-2 text-xl font-bold text-ink">{featured.name}</h3>
                   {radarUseLine(featured) && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">Boa para: {radarUseLine(featured)}</p>}
                  <p className="mt-2 text-3xl font-extrabold text-action">{formatBRL(featured.currentPrice)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{shortDiagnosis(featured)}</p>
                  <div className="mt-4 space-y-2 sm:mt-auto sm:pt-4">
                    <Link to={`${base}/$bikeId` as const} params={{ bikeId: featured.id }} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-action px-4 font-bold text-primary-foreground hover:opacity-90">Ver bike e histórico <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
                  </div>
                </div>
              </div>
              <div className="min-w-0">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><LineChart className="h-4 w-4 text-action" aria-hidden="true" /> Histórico diário registrado</p>
                <DailyPriceChart series={featured.metrics.series} focusVariation />
              </div>
            </div>
          </section>
        )}

        {!error && blocks.length > 0 && (
          <section aria-label="Rankings do Radar" className="responsive-container grid gap-5 pt-10 md:grid-cols-3">
            {blocks.map((block) => (
              <div key={block.title} className="rounded-2xl border border-line bg-card p-5">
                <h2 className="flex items-center gap-2 font-bold text-ink"><block.icon className="h-5 w-5 text-action" aria-hidden="true" /> {block.title}</h2>
                <ul className="mt-3 divide-y divide-line">
                  {block.list.map((e) => (
                    <li key={e.id}>
                      <Link to={`${base}/$bikeId` as const} params={{ bikeId: e.id }} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 py-3 hover:text-action">
                        <BikeMedia src={e.image} name={e.name} className="h-12 w-14 rounded-lg" />
                        <span className="min-w-0"><span className="block truncate font-semibold">{e.name}</span><span className="block font-bold text-action">{formatBRL(e.currentPrice)}</span></span>
                        {typeof e.dropPct === "number" && e.dropPct < 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-sm font-bold text-action"><ArrowDown className="h-4 w-4" aria-hidden="true" />{Math.abs(e.dropPct).toFixed(1).replace(".", ",")}%</span>
                        ) : <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {!error && entries.length > 0 && <div className="responsive-container pt-10" ref={catalogRef}>
          <section aria-label="Catálogo acompanhado" className="scroll-mt-24 [&_h2]:scroll-mt-24">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <SectionHeading id="todas" title={favoritesOnly ? `Bikes favoritas${favorites.loading || favorites.unavailable || !favorites.authenticated ? "" : ` (${filtered.length})`}` : `Todas as bikes monitoradas (${filtered.length})`} />
              <div className="flex flex-wrap items-center gap-2">
                {categories.length > 0 && <><label htmlFor="radar-category" className="text-sm text-muted-foreground">Uso / categoria</label><select id="radar-category" value={category} onChange={e => { setCategory(e.target.value); setChip(null); }} className="h-11 rounded-lg border border-line bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-action"><option value="">Todas</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}</select></>}
                <label htmlFor="radar-sort" className="text-sm text-muted-foreground">Ordenar por</label>
                <select id="radar-sort" aria-describedby={sort === "relevance" ? "radar-sort-help" : undefined} value={sort} onChange={e => setSort(e.target.value as SortKey)} className="h-11 rounded-lg border border-line bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-action">{SORTS.map(key => <option key={key} value={key}>{SORT_LABEL[key]}</option>)}</select>
              </div>
            </div>
            {sort === "relevance" && <p id="radar-sort-help" aria-live="polite" className="mb-4 text-sm text-muted-foreground">{initial.ok && initial.relevanceAvailable
              ? "Mais relevantes: bikes com mais cliques para ofertas nos últimos 30 dias."
              : "A ordenação por cliques está indisponível no momento. As bikes aparecem em ordem alfabética."}</p>}
            <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filtro rápido — escolha uma opção">{CHIPS.map(option => <button key={option} type="button" aria-pressed={chip === option} onClick={() => toggleChip(option)} className={`min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:ring-action ${chip === option ? "border-action bg-action text-primary-foreground" : "border-line bg-card text-ink"}`}>{CHIP_LABEL[option]}</button>)}{(chip || category) && <button type="button" onClick={() => { setChip(null); setCategory(""); }} className="min-h-11 px-3 text-sm font-semibold text-action underline">Limpar filtros</button>}</div>
            {favorites.enabled && (
              <div className="mb-5 space-y-2">
                <p className="text-sm text-muted-foreground">
                  Gostou de uma bike? Salve nos favoritos ou cadastre um alerta
                  para acompanhar o preço que você procura.
                </p>
                {favorites.authenticated && (
                  <button
                    type="button"
                    aria-pressed={favoritesOnly}
                    disabled={favorites.loading || favorites.unavailable}
                    onClick={() => setFavoritesOnly(!favoritesOnly)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:ring-action disabled:opacity-50 ${favoritesOnly ? "border-action bg-action text-primary-foreground" : "border-line bg-card text-ink"}`}
                  >
                    <Heart className="h-4 w-4" aria-hidden="true" /> Meus favoritos
                    {" "}({favorites.savedIds.size})
                  </button>
                )}
                {favorites.authenticated && favorites.loading && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Carregando favoritos…
                  </p>
                )}
                {favorites.error && (
                  <div role="alert" className="text-sm text-destructive">
                    {favorites.error}{" "}
                    <button type="button" onClick={favorites.retry} className="min-h-11 font-semibold underline">
                      Tentar novamente
                    </button>
                  </div>
                )}
              </div>
            )}
            {favoritesOnly && favorites.loading ? (
              <p role="status" className="rounded-lg bg-surface p-6 text-muted-foreground">Carregando suas bikes favoritas…</p>
            ) : favoritesOnly && !favorites.authenticated ? (
              <div className="rounded-lg bg-surface p-6 text-muted-foreground">
                <p>Entre na sua conta para ver suas bikes favoritas.</p>
                <a href={memberLoginHref(RADAR_FAVORITES_HREF)} className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline">Entrar para ver favoritas</a>
              </div>
            ) : favoritesOnly && favorites.unavailable ? null : filtered.length ? (
              <>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visibleEntries.map(entry => <RadarBikeCard key={entry.id} entry={entry}
                  favorite={favorites.enabled ? {
                    saved: favorites.savedIds.has(entry.id), busy: favorites.pending.has(entry.id),
                    disabled: favorites.loading || favorites.unavailable,
                    error: favorites.errors[entry.id], onToggle: () => void favorites.toggle(entry.id),
                  } : undefined}
                  onPriceAlert={() => { trackRadar("radar_alert_opened", { bike_id: entry.id, source: "catalog" }); setAlertEntry(entry); }}
                />)}</div>
                {visibleEntries.length < filtered.length && (
                  <div className="mt-7 flex justify-center">
                    <button type="button" onClick={() => setVisibleCount(count => count + INITIAL_CATALOG_SIZE)} className="min-h-12 rounded-xl border border-action px-6 font-bold text-action hover:bg-mint/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2">
                      Carregar mais bikes ({filtered.length - visibleEntries.length})
                    </button>
                  </div>
                )}
              </>
            ) : <p className="rounded-lg bg-surface p-6 text-muted-foreground">{favoritesOnly ? "Nenhuma bike favoritada corresponde a esses filtros. Use o coração nos cards para salvar suas bikes." : "Nenhuma bike encontrada com esses filtros."} <button type="button" className="font-semibold text-action underline" onClick={() => { setQuery(""); setChip(null); setCategory(""); setFavoritesOnly(false); }}>Ver todas as bikes</button></p>}
          </section>
        </div>}

        <div className="responsive-container py-10">
           {error && (
            <p className="rounded-xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
              Não foi possível carregar o histórico agora. Tente novamente em alguns minutos.
            </p>
          )}

           {!error && entries.length === 0 && (
            <p className="rounded-xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
              Ainda não há bikes com acompanhamento disponível.
            </p>
          )}

           {!error && entries.length > 0 && (
            <>
              <ArchivedHistorySection bikes={archived} base={base} />
              <div className="mt-10 space-y-2 text-sm text-muted-foreground">
                <p>
                  Os preços exibidos são os que registramos nas nossas verificações. Preço e disponibilidade podem mudar
                  no Mercado Livre. Usamos links de afiliado.
                </p>
                {summary.atLowest > 0 && (
                  <p>
                    Quando dizemos “menor preço registrado”, falamos do menor valor já registrado por nós — nunca
                    comparação com outras lojas.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {alertEntry && (
        <PriceAlertDialog
          key={alertEntry.id}
          open
          onOpenChange={(open) => { if (!open) setAlertEntry(null); }}
          bikeId={alertEntry.id}
          bikeName={alertEntry.name}
          currentPrice={alertEntry.currentPrice}
        />
      )}
      <SiteFooter />
    </div>
  );
};

export default Acompanhamento;
