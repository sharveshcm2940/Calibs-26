import type { ActivityDto, BusinessDetail, BusinessRow, ComparisonDto, DecisionMakerDto, FindingDto, JobDto, NotificationDto, OverviewDto, Paged, RecommendationDto, SearchDto, SourceDto, UserDto } from "@onesash/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useMode } from "../lib/mode";
import { useToast } from "../components/ui/toast";
import { api, qs } from "./client";

type Params = Record<string, string | number | null | undefined>;
const running = (j: { status: string }) => j.status === "QUEUED" || j.status === "RUNNING";

function useList<T>(path: string, params: Params) {
  const { mode } = useMode();
  return useQuery({ queryKey: [path, mode, params], queryFn: () => api<T>(`/${path}${qs({ ...params, mode })}`), placeholderData: keepPreviousData });
}
export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<UserDto>("/auth/me"), retry: false, staleTime: 5 * 60_000 });
export const useOverview = () => { const { mode } = useMode(); return useQuery({ queryKey: ["overview", mode], queryFn: () => api<OverviewDto>(`/overview?mode=${mode}`) }); };
export const useBusinesses = (p: Params) => useList<Paged<BusinessRow>>("businesses", p);
export const useFindings = (p: Params) => useList<Paged<FindingDto> & { categories: string[] }>("findings", p);
export const usePeople = (p: Params) => useList<Paged<DecisionMakerDto>>("people", p);
export const useRecommendations = (p: Params) => useList<Paged<{ business: BusinessRow; recommendation: RecommendationDto }>>("recommendations", p);
export interface ComparisonRow { business: BusinessRow; competitors: number; analysedAt: string | null; provenance: ComparisonDto["provenance"] | null; gaps: number; advantages: number }
export const useComparisons = (p: Params) => useList<Paged<ComparisonRow>>("comparisons", p);
export const useActivity = (p: Params) => useList<Paged<ActivityDto>>("activity", p);
export const useJobs = (p: Params) => {
  const { mode } = useMode();
  return useQuery({ queryKey: ["jobs", mode, p], queryFn: () => api<Paged<JobDto>>(`/jobs${qs({ ...p, mode })}`), placeholderData: keepPreviousData, refetchInterval: (q) => (q.state.data?.items.some(running) ? 2500 : false) });
};
export const useFacets = () => { const { mode } = useMode(); return useQuery({ queryKey: ["businesses", "facets", mode], queryFn: () => api<{ industries: string[]; cities: string[] }>(`/businesses/facets?mode=${mode}`) }); };
export const useBusiness = (id: string) => useQuery({ queryKey: ["business", id], queryFn: () => api<BusinessDetail>(`/businesses/${id}`), refetchInterval: (q) => (q.state.data?.jobs.some(running) ? 2000 : false) });
export const useSources = () => useQuery({ queryKey: ["sources"], queryFn: () => api<SourceDto[]>("/sources"), staleTime: Infinity });
export const useSearch = (id: string | null) => useQuery({ queryKey: ["discovery", id], queryFn: () => api<SearchDto>(`/discovery/${id}`), enabled: !!id, refetchInterval: (q) => (q.state.data && running(q.state.data.job) ? 1500 : false) });
export const useNotifications = () => useQuery({ queryKey: ["notifications"], queryFn: () => api<{ items: NotificationDto[]; unread: number }>("/notifications"), refetchInterval: 15_000 });
export const useActiveJobs = () => useQuery({ queryKey: ["jobs", "active"], queryFn: () => api<{ count: number }>("/jobs/active"), refetchInterval: (q) => (q.state.data?.count ? 4000 : 20_000) });
export const useTeam = () => useQuery({ queryKey: ["team"], queryFn: () => api<UserDto[]>("/team") });
export const useDemoStatus = () => useQuery({ queryKey: ["demo"], queryFn: () => api<{ count: number }>("/demo") });

/** One write helper: errors become a toast unless the form shows them, and stale lists are refreshed. */
export function useWrite<V = void, R = unknown>(fn: (v: V) => Promise<R>, opts: { success?: string; keys?: QueryKey[]; onSuccess?: (r: R, v: V) => void; quiet?: boolean } = {}) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => {
      if (opts.keys) opts.keys.forEach((queryKey) => void client.invalidateQueries({ queryKey }));
      else void client.invalidateQueries({ predicate: (q) => !["me", "sources"].includes(String(q.queryKey[0])) });
      if (opts.success) toast(opts.success);
      opts.onSuccess?.(r, v);
    },
    onError: (e) => { if (!opts.quiet) toast(e.message, "error"); },
  });
}
