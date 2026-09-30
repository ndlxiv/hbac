import {
  ACTIVITY_ICONS, MAX_AUDIENCE, MAX_BENEFITS, MAX_PRIZES, friendlyError, parseVideoUrl, vnNowString, type AboutContent, type ActivitiesContent, type CompetitionContent,
  type RecruitmentContent, type SiteContent, type SiteContentForEdit, type SiteSection,
} from '@hbac/contract';
import { ExternalLink, LayoutTemplate } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useNow } from '../../hooks/use-now';
import { RecapVideo } from '../../public/components/RecapVideo';
import { ACTIVITY_ICON_COMPONENTS } from '../../public/sections/Activities';
import { useSiteContentForEdit, useUpdateSiteContent } from '../../services/queries';
import { moveItem, recruitmentStatus, removeItem, replaceItem } from './content-helpers';
import { AddButton, Card, Field, Row, SaveBar } from './fields';
import { HbaacExtraCards, ImageField } from './HbaacExtras';
import { Spinner } from '../../components/ui/Spinner';

const TABS: Array<{ key: SiteSection; label: string }> = [
  { key: 'about', label: 'Giới thiệu' },
  { key: 'activities', label: 'Hoạt động' },
  { key: 'recruitment', label: 'Tuyển thành viên' },
  { key: 'competition', label: 'HBAAC' },
];

/**
 * Editing the public site copy (permission site.manage).
 *
 * Each tab owns a draft of its section and saves only that section, so two
 * people editing different tabs cannot overwrite each other. The server
 * validates everything again; the form only makes the common mistakes hard.
 */
export function SiteContentPage({ embedded = false }: { embedded?: boolean }) {
  const { data, isPending } = useSiteContentForEdit();
  const [tab, setTab] = useState<SiteSection>('about');

  return (
    <div className={embedded ? 'space-y-4' : 'mx-auto max-w-4xl space-y-4'}>
      <div className={`flex flex-wrap items-center gap-2 ${embedded ? 'justify-end' : 'justify-between'}`}>
        {/* Inside Cài đặt the tab already names it (Plan X4). */}
        {!embedded && (
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
            <LayoutTemplate size={20} className="text-brand-600 dark:text-brand-400" /> Nội dung trang
          </h2>
        )}
        <a
          href={tab === 'competition' ? '/hbaac' : '/'}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
        >
          <ExternalLink size={14} /> Xem trang
        </a>
      </div>

      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:flex dark:bg-navy-800">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
              tab === t.key ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isPending || !data ? (
        <Spinner />
      ) : (
        <>
          {tab === 'about' && <AboutTab data={data} />}
          {tab === 'activities' && <ActivitiesTab data={data} />}
          {tab === 'recruitment' && <RecruitmentTab data={data} />}
          {tab === 'competition' && <CompetitionTab data={data} />}
        </>
      )}
    </div>
  );
}

/** A section's draft, re-seeded whenever the saved copy changes. */
function useDraft<S extends SiteSection>(data: SiteContentForEdit, section: S) {
  const saved = data.content[section];
  const [draft, setDraft] = useState<SiteContent[S]>(saved);
  useEffect(() => setDraft(saved), [saved]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const update = useUpdateSiteContent();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const save = async (value: SiteContent[S] = draft, message = 'Đã lưu, trang công khai đã cập nhật') => {
    try {
      await update.mutateAsync({ section, data: value });
      toast.success(message);
      return true;
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
      return false;
    }
  };

  const bar = (
    <SaveBar dirty={dirty} busy={update.isPending} onSave={() => void save()} onReset={() => setDraft(saved)} updated={data.updated[section]} />
  );
  return { saved, draft, setDraft, dirty, save, busy: update.isPending, bar };
}

function AboutTab({ data }: { data: SiteContentForEdit }) {
  const { draft, setDraft, bar } = useDraft(data, 'about');
  const set = (stats: AboutContent['stats']) => setDraft({ ...draft, stats });
  return (
    <div className="space-y-4">
      <Card title="Số liệu">
        <div className="grid gap-3 sm:grid-cols-3">
          {draft.stats.map((s, i) => (
            <div key={i} className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
              <Field label={`Giá trị #${i + 1}`} value={s.value} max={12} onChange={(value) => set(replaceItem(draft.stats, i, { value }))} />
              <Field label="Nhãn" value={s.label} max={40} onChange={(label) => set(replaceItem(draft.stats, i, { label }))} />
            </div>
          ))}
        </div>
      </Card>
      {bar}
    </div>
  );
}

function ActivitiesTab({ data }: { data: SiteContentForEdit }) {
  const { draft, setDraft, bar } = useDraft(data, 'activities');
  const set = (items: ActivitiesContent['items']) => setDraft({ ...draft, items });
  return (
    <div className="space-y-4">
      <Card title="Thẻ hoạt động">
        <div className="space-y-2">
          {draft.items.map((a, i) => (
            <Row
              key={i}
              index={i}
              count={draft.items.length}
              onMove={(d) => set(moveItem(draft.items, i, d))}
              onRemove={() => set(removeItem(draft.items, i))}
              canRemove={draft.items.length > 1}
            >
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`Icon thẻ ${i + 1}`}>
                {ACTIVITY_ICONS.map((key) => {
                  const Icon = ACTIVITY_ICON_COMPONENTS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={a.icon === key}
                      aria-label={key}
                      onClick={() => set(replaceItem(draft.items, i, { icon: key }))}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                        a.icon === key
                          ? 'bg-brand-600 text-white'
                          : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:text-brand-600 dark:bg-navy-800 dark:text-slate-300 dark:ring-navy-700'
                      }`}
                    >
                      <Icon size={15} />
                    </button>
                  );
                })}
              </div>
              <Field label="Tiêu đề" value={a.title} max={60} onChange={(title) => set(replaceItem(draft.items, i, { title }))} />
              <Field label="Mô tả" value={a.body} max={300} multiline onChange={(body) => set(replaceItem(draft.items, i, { body }))} />
            </Row>
          ))}
          <AddButton
            label="Thêm thẻ"
            disabled={draft.items.length >= 8}
            onClick={() => set([...draft.items, { icon: 'lightbulb', title: '', body: '' }])}
          />
        </div>
      </Card>
      {bar}
    </div>
  );
}

const TONE: Record<ReturnType<typeof recruitmentStatus>['tone'], string> = {
  off: 'bg-slate-100 text-slate-600 dark:bg-navy-900 dark:text-slate-300',
  waiting: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  open: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  closed: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
};

function RecruitmentTab({ data }: { data: SiteContentForEdit }) {
  const { saved, draft, setDraft, save, busy, bar } = useDraft(data, 'recruitment');
  const now = useNow();
  const status = recruitmentStatus(saved, now);
  const set = (patch: Partial<RecruitmentContent>) => setDraft({ ...draft, ...patch });

  // The switch saves on its own, on top of the SAVED copy, so flipping it
  // never publishes half-finished edits sitting in the form.
  const toggle = async () => {
    const next = !saved.enabled;
    if (await save({ ...saved, enabled: next }, next ? 'Đã bật đợt tuyển: trang /join và mục trên menu đã hiện' : 'Đã tắt đợt tuyển')) {
      setDraft((d) => ({ ...d, enabled: next }));
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Đợt tuyển thành viên">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
          <div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-100">Hiện mục Tuyển thành viên</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Lưu ngay khi bấm.</p>
          </div>
          <button
            role="switch"
            aria-checked={saved.enabled}
            aria-label="Bật/tắt đợt tuyển"
            onClick={() => void toggle()}
            disabled={busy}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 ${
              saved.enabled ? 'bg-brand-600' : 'bg-slate-300 dark:bg-navy-600'
            }`}
          >
            <span className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${saved.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
        <p data-testid="recruitment-status" className={`rounded-xl px-3 py-2 text-xs font-semibold ${TONE[status.tone]}`}>
          {status.text}
        </p>
      </Card>

      <Card title="Thông tin đợt tuyển">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mùa (năm)" value={draft.season} max={20} onChange={(season) => set({ season })} />
          <Field label="Link form đăng ký" type="url" value={draft.applyUrl} max={500} placeholder="https://forms.gle/…" onChange={(applyUrl) => set({ applyUrl })} />
          <Field label="Mở nhận đơn (giờ VN)" type="datetime-local" value={draft.opensAt} onChange={(opensAt) => set({ opensAt })} />
          <Field label="Đóng nhận đơn (giờ VN)" type="datetime-local" value={draft.closesAt} onChange={(closesAt) => set({ closesAt })} />
        </div>
        <Field label="Đoạn giới thiệu" value={draft.intro} max={500} multiline onChange={(intro) => set({ intro })} />
      </Card>

      <Card title="Các mốc">
        <div className="space-y-2">
          {draft.steps.map((s, i) => (
            <Row
              key={i}
              index={i}
              count={draft.steps.length}
              onMove={(d) => set({ steps: moveItem(draft.steps, i, d) })}
              onRemove={() => set({ steps: removeItem(draft.steps, i) })}
              canRemove={draft.steps.length > 1}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Tên mốc" value={s.title} max={80} onChange={(title) => set({ steps: replaceItem(draft.steps, i, { title }) })} />
                <Field label="Ngày giờ (giờ VN)" type="datetime-local" value={s.at} onChange={(at) => set({ steps: replaceItem(draft.steps, i, { at }) })} />
              </div>
            </Row>
          ))}
          <AddButton
            label="Thêm mốc"
            disabled={draft.steps.length >= 10}
            onClick={() => set({ steps: [...draft.steps, { title: '', at: draft.steps[draft.steps.length - 1]?.at ?? vnNowString() }] })}
          />
        </div>
      </Card>

      <Card title="Vào HBAC bạn được gì">
        <div className="space-y-2">
          {draft.benefits.map((b, i) => (
            <Row
              key={i}
              index={i}
              count={draft.benefits.length}
              onMove={(d) => set({ benefits: moveItem(draft.benefits, i, d) })}
              onRemove={() => set({ benefits: removeItem(draft.benefits, i) })}
            >
              <Field label="Tiêu đề" value={b.title} max={60} onChange={(title) => set({ benefits: replaceItem(draft.benefits, i, { title }) })} />
              <Field label="Mô tả" value={b.body} max={200} multiline onChange={(body) => set({ benefits: replaceItem(draft.benefits, i, { body }) })} />
            </Row>
          ))}
          <AddButton label="Thêm ý" disabled={draft.benefits.length >= MAX_BENEFITS} onClick={() => set({ benefits: [...draft.benefits, { title: '', body: '' }] })} />
        </div>
      </Card>

      <Card title="Chúng tôi tìm ai">
        <div className="space-y-2">
          {draft.audience.map((line, i) => (
            <Row
              key={i}
              index={i}
              count={draft.audience.length}
              onMove={(d) => set({ audience: moveItem(draft.audience, i, d) })}
              onRemove={() => set({ audience: draft.audience.filter((_, j) => j !== i) })}
            >
              <Field label={`Dòng ${i + 1}`} value={line} max={160} onChange={(v) => set({ audience: draft.audience.map((x, j) => (j === i ? v : x)) })} />
            </Row>
          ))}
          <AddButton label="Thêm dòng" disabled={draft.audience.length >= MAX_AUDIENCE} onClick={() => set({ audience: [...draft.audience, ''] })} />
        </div>
      </Card>

      <Card title="Câu hỏi thường gặp">
        <div className="space-y-2">
          {draft.faq.map((f, i) => (
            <Row
              key={i}
              index={i}
              count={draft.faq.length}
              onMove={(d) => set({ faq: moveItem(draft.faq, i, d) })}
              onRemove={() => set({ faq: removeItem(draft.faq, i) })}
            >
              <Field label="Câu hỏi" value={f.q} max={200} onChange={(q) => set({ faq: replaceItem(draft.faq, i, { q }) })} />
              <Field label="Trả lời" value={f.a} max={1000} multiline onChange={(a) => set({ faq: replaceItem(draft.faq, i, { a }) })} />
            </Row>
          ))}
          <AddButton label="Thêm câu hỏi" disabled={draft.faq.length >= 20} onClick={() => set({ faq: [...draft.faq, { q: '', a: '' }] })} />
        </div>
      </Card>
      {bar}
    </div>
  );
}

function CompetitionTab({ data }: { data: SiteContentForEdit }) {
  const { draft, setDraft, bar } = useDraft(data, 'competition');
  const set = (patch: Partial<CompetitionContent>) => setDraft({ ...draft, ...patch });

  return (
    <div className="space-y-4">
      <Card title="Thông tin chung">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mùa (năm)" value={draft.season} max={20} onChange={(season) => set({ season })} />
          <Field label="Link đăng ký dự thi" type="url" value={draft.registerUrl} max={500} placeholder="https://forms.gle/…" onChange={(registerUrl) => set({ registerUrl })} />
          <Field label="Mở đăng ký (giờ VN)" type="datetime-local" value={draft.opensAt} onChange={(opensAt) => set({ opensAt })} />
          <Field label="Đóng đăng ký (giờ VN)" type="datetime-local" value={draft.closesAt} onChange={(closesAt) => set({ closesAt })} />
        </div>
        <Field label="Khẩu hiệu" value={draft.tagline} max={200} onChange={(tagline) => set({ tagline })} />
        <Field label="Tiêu đề giới thiệu (không bắt buộc)" value={draft.introTitle} max={120} onChange={(introTitle) => set({ introTitle })} />
        <Field label="Đoạn giới thiệu cạnh ảnh (không bắt buộc)" value={draft.intro} max={600} multiline onChange={(intro) => set({ intro })} />
      </Card>

      <Card title="Ba vòng thi">
        <div className="grid gap-3 sm:grid-cols-3">
          {draft.highlights.map((h, i) => (
            <div key={i} className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
              <Field label={`Vòng ${i + 1}`} value={h.title} max={60} onChange={(title) => set({ highlights: replaceItem(draft.highlights, i, { title }) })} />
              <Field label="Mô tả" value={h.body} max={200} multiline onChange={(body) => set({ highlights: replaceItem(draft.highlights, i, { body }) })} />
              <ImageField label="Ảnh vòng thi" value={h.image} onChange={(image) => set({ highlights: replaceItem(draft.highlights, i, { image }) })} />
              <Field label="Dòng ngày (hiện nguyên văn)" value={h.when} max={60} placeholder="17/05 – 21/05/2026" onChange={(when) => set({ highlights: replaceItem(draft.highlights, i, { when }) })} />
              <Field label="Bắt đầu (giờ VN, để đánh dấu vòng đang diễn ra)" type="datetime-local" value={h.at} onChange={(at) => set({ highlights: replaceItem(draft.highlights, i, { at }) })} />
            </div>
          ))}
        </div>
      </Card>

      <Card title="Lịch trình">
        <div className="space-y-2">
          {draft.timeline.map((t, i) => (
            <Row
              key={i}
              index={i}
              count={draft.timeline.length}
              onMove={(d) => set({ timeline: moveItem(draft.timeline, i, d) })}
              onRemove={() => set({ timeline: removeItem(draft.timeline, i) })}
              canRemove={draft.timeline.length > 1}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Tên vòng" value={t.title} max={80} onChange={(title) => set({ timeline: replaceItem(draft.timeline, i, { title }) })} />
                <Field label="Ngày giờ (giờ VN)" type="datetime-local" value={t.at} onChange={(at) => set({ timeline: replaceItem(draft.timeline, i, { at }) })} />
              </div>
            </Row>
          ))}
          <AddButton
            label="Thêm vòng"
            disabled={draft.timeline.length >= 10}
            onClick={() => set({ timeline: [...draft.timeline, { title: '', at: draft.timeline[draft.timeline.length - 1]?.at ?? vnNowString(), detail: '' }] })}
          />
        </div>
      </Card>

      <Card title="Giải thưởng">
        <div className="space-y-2">
          {draft.prizes.map((p, i) => (
            <Row
              key={i}
              index={i}
              count={draft.prizes.length}
              onMove={(d) => set({ prizes: moveItem(draft.prizes, i, d) })}
              onRemove={() => set({ prizes: removeItem(draft.prizes, i) })}
              canRemove={draft.prizes.length > 1}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Hạng" value={p.place} max={40} onChange={(place) => set({ prizes: replaceItem(draft.prizes, i, { place }) })} />
                <Field label="Giá trị" value={p.value} max={40} onChange={(value) => set({ prizes: replaceItem(draft.prizes, i, { value }) })} />
              </div>
            </Row>
          ))}
          <AddButton label="Thêm giải" disabled={draft.prizes.length >= MAX_PRIZES} onClick={() => set({ prizes: [...draft.prizes, { place: '', value: '' }] })} />
        </div>
      </Card>

      <Card title="Video recap">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Link YouTube hoặc video Facebook"
            type="url"
            value={draft.recapVideoUrl}
            max={500}
            placeholder="https://youtu.be/…"
            onChange={(recapVideoUrl) => set({ recapVideoUrl })}
          />
          <Field label="Tiêu đề (không bắt buộc)" value={draft.recapTitle} max={120} placeholder="Recap HBAAC 2025" onChange={(recapTitle) => set({ recapTitle })} />
        </div>
        {draft.recapVideoUrl.trim() &&
          (parseVideoUrl(draft.recapVideoUrl.trim()) ? (
            <div className="max-w-md">
              <RecapVideo url={draft.recapVideoUrl.trim()} title={draft.recapTitle} />
            </div>
          ) : (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" data-testid="recap-invalid">
              Chưa nhận ra link này. Dùng link YouTube (youtube.com, youtu.be) hoặc link video Facebook.
            </p>
          ))}
      </Card>

      <HbaacExtraCards draft={draft} set={set} />

      <Card title="Câu hỏi thường gặp">
        <div className="space-y-2">
          {draft.faq.map((f, i) => (
            <Row
              key={i}
              index={i}
              count={draft.faq.length}
              onMove={(d) => set({ faq: moveItem(draft.faq, i, d) })}
              onRemove={() => set({ faq: removeItem(draft.faq, i) })}
            >
              <Field label="Câu hỏi" value={f.q} max={200} onChange={(q) => set({ faq: replaceItem(draft.faq, i, { q }) })} />
              <Field label="Trả lời" value={f.a} max={1000} multiline onChange={(a) => set({ faq: replaceItem(draft.faq, i, { a }) })} />
            </Row>
          ))}
          <AddButton label="Thêm câu hỏi" disabled={draft.faq.length >= 20} onClick={() => set({ faq: [...draft.faq, { q: '', a: '' }] })} />
        </div>
      </Card>
      {bar}
    </div>
  );
}
