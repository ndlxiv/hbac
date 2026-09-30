import { HBAAC_LIMITS, mediaUrl, type CaptionedImage, type CompetitionContent, type SiteLogo } from '@hbac/contract';
import { ImagePlus, X } from 'lucide-react';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { moveItem, removeItem, replaceItem } from './content-helpers';
import { AddButton, Card, Field, Row } from './fields';

// The library dialog is the posts screen's; loaded on the first "Chọn ảnh".
const MediaLibrary = lazy(() => import('../posts/MediaLibrary').then((m) => ({ default: m.MediaLibrary })));

type Set = (patch: Partial<CompetitionContent>) => void;

/**
 * The HBAAC page's parts added in Plan AN: pictures, figures, organisers,
 * sponsors, judges, training, finalists, moments, contact. Every part is
 * optional; an empty one is simply not shown on the page.
 */
export function HbaacExtraCards({ draft, set }: { draft: CompetitionContent; set: Set }) {
  const L = HBAAC_LIMITS;
  return (
    <>
      <Card title="Ảnh nền và poster">
        <div className="grid gap-3 sm:grid-cols-4">
          <ImageField label="Ảnh nền đầu trang" value={draft.keyVisual} onChange={(keyVisual) => set({ keyVisual })} />
          <ImageField label="Poster đăng ký (có QR)" value={draft.registerPoster} onChange={(registerPoster) => set({ registerPoster })} />
          <ImageField label="Ảnh chờ video recap" value={draft.recapPoster} onChange={(recapPoster) => set({ recapPoster })} />
          <ImageField label="Ảnh cúp trên bục giải" value={draft.prizeImage} onChange={(prizeImage) => set({ prizeImage })} />
        </div>
      </Card>

      <Card title="Khối đơn đăng ký (khi đang mở đơn)">
        <Field label="Ghi chú cạnh đơn" value={draft.registerNote} max={300} multiline placeholder="Đăng ký theo đội, tối đa 4 thành viên…" onChange={(registerNote) => set({ registerNote })} />
        <Field label="Chưa có đội? (để trống thì ẩn)" value={draft.soloNote} max={200} placeholder="Đăng ký cá nhân, Ban tổ chức sẽ ghép đội cho bạn." onChange={(soloNote) => set({ soloNote })} />
        <Field label="Link thể lệ đầy đủ" type="url" value={draft.rulesUrl} max={500} placeholder="https://…" onChange={(rulesUrl) => set({ rulesUrl })} />
      </Card>

      <Card title="Khi mùa thi đã khép lại">
        <Field label="Lời cảm ơn" value={draft.closingNote} max={300} multiline onChange={(closingNote) => set({ closingNote })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Link bài tổng kết" type="url" value={draft.summaryUrl} max={500} placeholder="https://hbac.io.vn/news/…" onChange={(summaryUrl) => set({ summaryUrl })} />
          <Field label="Thời lượng video recap" value={draft.recapLength} max={12} placeholder="3:11" onChange={(recapLength) => set({ recapLength })} />
        </div>
      </Card>

      <Card title="Nhãn ngắn dưới đoạn giới thiệu">
        <ListEditor
          items={draft.chips}
          max={L.chips}
          addLabel="Thêm nhãn"
          blank=""
          onChange={(chips) => set({ chips })}
          render={(chip, _patch, replace) => <Field label="Nhãn" value={chip} max={40} placeholder="Đội tối đa 4 người" onChange={replace} />}
        />
      </Card>

      <Card title="Những con số ấn tượng">
        <ListEditor
          items={draft.stats}
          max={L.stats}
          addLabel="Thêm con số"
          blank={{ value: '', label: '' }}
          onChange={(stats) => set({ stats })}
          render={(s, patch) => (
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Con số" value={s.value} max={16} placeholder="325.000+" onChange={(value) => patch({ value })} />
              <Field label="Nhãn" value={s.label} max={60} placeholder="lượt xem" onChange={(label) => patch({ label })} />
            </div>
          )}
        />
      </Card>

      <CaptionedList title="Ảnh cạnh phần giới thiệu" captionLabel="Mô tả ảnh (không hiện trên ảnh, dành cho trình đọc màn hình)" items={draft.photos} max={L.photos} onChange={(photos) => set({ photos })} />
      <CaptionedList title="Đơn vị tổ chức" captionLabel="Tên đơn vị" items={draft.organizers} max={L.organizers} onChange={(organizers) => set({ organizers })} />

      <Card title="Bảo trợ chuyên môn">
        <LogoList items={draft.patrons} max={L.patrons} onChange={(patrons) => set({ patrons })} />
      </Card>

      <Card title="Nhà tài trợ và đồng hành">
        <ListEditor
          items={draft.sponsorTiers}
          max={L.tiers}
          addLabel="Thêm hạng"
          blank={{ tier: '', logos: [] }}
          onChange={(sponsorTiers) => set({ sponsorTiers })}
          render={(t, patch) => (
            <>
              <Field label="Tên hạng" value={t.tier} max={60} placeholder="Nhà tài trợ Vàng" onChange={(tier) => patch({ tier })} />
              <LogoList items={t.logos} max={L.logosPerTier} onChange={(logos) => patch({ logos })} />
            </>
          )}
        />
      </Card>

      <Card title="Giám khảo">
        <ListEditor
          items={draft.judges}
          max={L.judges}
          addLabel="Thêm giám khảo"
          blank={{ image: '', name: '', title: '' }}
          onChange={(judges) => set({ judges })}
          render={(j, patch) => (
            <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
              <ImageField label="Ảnh" value={j.image} onChange={(image) => patch({ image })} />
              <div className="space-y-2">
                <Field label="Họ tên" value={j.name} max={80} onChange={(name) => patch({ name })} />
                <Field label="Chức danh" value={j.title} max={200} multiline onChange={(title) => patch({ title })} />
              </div>
            </div>
          )}
        />
      </Card>

      <Card title="Training (không bắt buộc)">
        <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
          <ImageField label="Ảnh" value={draft.training.image} onChange={(image) => set({ training: { ...draft.training, image } })} />
          <div className="space-y-2">
            <Field label="Tiêu đề (để trống thì ẩn)" value={draft.training.title} max={120} onChange={(title) => set({ training: { ...draft.training, title } })} />
            <Field label="Mô tả" value={draft.training.body} max={400} multiline onChange={(body) => set({ training: { ...draft.training, body } })} />
          </div>
        </div>
      </Card>

      <Card title="Các đội vào chung kết">
        <ListEditor
          items={draft.finalists}
          max={L.finalists}
          addLabel="Thêm đội"
          blank={{ image: '', team: '', award: '', schools: '' }}
          onChange={(finalists) => set({ finalists })}
          render={(f, patch) => (
            <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
              <ImageField label="Ảnh đội" value={f.image} onChange={(image) => patch({ image })} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Tên đội" value={f.team} max={60} onChange={(team) => patch({ team })} />
                <Field label="Giải (để trống nếu chưa trao)" value={f.award} max={80} onChange={(award) => patch({ award })} />
                <Field label="Trường" value={f.schools} max={120} onChange={(schools) => patch({ schools })} />
              </div>
            </div>
          )}
        />
      </Card>

      <CaptionedList title="Khoảnh khắc chung kết (ảnh đầu là ảnh lớn, có thêm dòng phụ)" items={draft.moments} max={L.moments} withNote onChange={(moments) => set({ moments })} />
      <Card title="Link toàn bộ album (không bắt buộc)">
        <Field label="Link album" type="url" value={draft.albumUrl} max={500} placeholder="https://facebook.com/…" onChange={(albumUrl) => set({ albumUrl })} />
      </Card>

      <Card title="Liên hệ">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Hộp thư"
            value={draft.contact.mailbox}
            max={120}
            placeholder="hbac@gmail.com"
            onChange={(mailbox) => set({ contact: { ...draft.contact, mailbox } })}
          />
          <Field
            label="Link Fanpage"
            type="url"
            value={draft.contact.fanpageUrl}
            max={500}
            placeholder="https://facebook.com/…"
            onChange={(fanpageUrl) => set({ contact: { ...draft.contact, fanpageUrl } })}
          />
          <Field label="Địa điểm" value={draft.contact.location} max={120} onChange={(location) => set({ contact: { ...draft.contact, location } })} />
        </div>
      </Card>
    </>
  );
}

/** A list with add, move and remove; `render` edits one item through `patch`. */
function ListEditor<T>({
  items,
  max,
  addLabel,
  blank,
  onChange,
  render,
}: {
  items: T[];
  max: number;
  addLabel: string;
  blank: T;
  onChange: (items: T[]) => void;
  render: (item: T, patch: (p: Partial<T>) => void, replace: (v: T) => void) => ReactNode;
}) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <Row
          key={i}
          index={i}
          count={items.length}
          onMove={(d) => onChange(moveItem(items, i, d))}
          onRemove={() => onChange(removeItem(items, i))}
        >
          {render(
            it,
            (p) => onChange(replaceItem(items, i, p)),
            (v) => onChange(items.map((x, k) => (k === i ? v : x))),
          )}
        </Row>
      ))}
      <AddButton label={`${addLabel} (${items.length}/${max})`} disabled={items.length >= max} onClick={() => onChange([...items, structuredClone(blank)])} />
    </div>
  );
}

function CaptionedList({
  title,
  items,
  max,
  onChange,
  captionLabel = 'Chú thích',
  withNote = false,
}: {
  title: string;
  items: CaptionedImage[];
  max: number;
  onChange: (items: CaptionedImage[]) => void;
  captionLabel?: string;
  withNote?: boolean;
}) {
  return (
    <Card title={title}>
      <ListEditor
        items={items}
        max={max}
        addLabel="Thêm ảnh"
        blank={{ image: '', caption: '' }}
        onChange={onChange}
        render={(p, patch) => (
          <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
            <ImageField label="Ảnh" value={p.image} onChange={(image) => patch({ image })} />
            <div className="space-y-2">
              <Field label={captionLabel} value={p.caption} max={120} onChange={(caption) => patch({ caption })} />
              {withNote && <Field label="Dòng phụ" value={p.note ?? ''} max={120} onChange={(note) => patch({ note })} />}
            </div>
          </div>
        )}
      />
    </Card>
  );
}

function LogoList({ items, max, onChange }: { items: SiteLogo[]; max: number; onChange: (items: SiteLogo[]) => void }) {
  return (
    <ListEditor
      items={items}
      max={max}
      addLabel="Thêm đơn vị"
      blank={{ name: '', image: '' }}
      onChange={onChange}
      render={(l, patch) => (
        <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
          <ImageField label="Logo" value={l.image} fit="contain" onChange={(image) => patch({ image })} />
          <Field label="Tên đơn vị" value={l.name} max={80} onChange={(name) => patch({ name })} />
        </div>
      )}
    />
  );
}

/** A picture from the library: preview, choose, remove. Stores the key, never a URL. */
export function ImageField({
  label,
  value,
  onChange,
  fit = 'cover',
}: {
  label: string;
  value: string;
  onChange: (key: string) => void;
  fit?: 'cover' | 'contain';
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1">
      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white text-slate-400 hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:border-navy-600 dark:bg-navy-800"
          aria-label={value ? `Đổi ảnh: ${label}` : `Chọn ảnh: ${label}`}
        >
          {value ? (
            <img src={mediaUrl(value)} alt="" loading="lazy" className={`h-full w-full ${fit === 'contain' ? 'object-contain p-2' : 'object-cover'}`} />
          ) : (
            <span className="flex flex-col items-center gap-1 text-xs font-semibold">
              <ImagePlus size={18} /> Chọn ảnh
            </span>
          )}
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Bỏ ảnh: ${label}`}
            className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-slate-500 shadow hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-800/90"
          >
            <X size={14} />
          </button>
        )}
      </div>
      {open && (
        <Suspense fallback={null}>
          <MediaLibrary
            onClose={() => setOpen(false)}
            onPick={(m) => {
              onChange(m.key);
              setOpen(false);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
