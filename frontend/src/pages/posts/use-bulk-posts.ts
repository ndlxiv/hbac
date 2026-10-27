import { POST_CATEGORY_LABELS, type AdminPost, type PostCategory } from '@hbac/contract';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useBulkRun } from '../../hooks/use-bulk-run';
import { useDeletePost, useSetPostStatus, useUpdatePost } from '../../services/queries';
import { postState } from './posts-list';

/**
 * Doing the same thing to several articles of Bài viết at once (Plan BW): take them down (which also ends a
 * schedule), move them to another category, delete them. Each goes through the same action and the same server
 * rules as one (`useBulkRun`); one question for the whole choice. True once it ran.
 */
export function useBulkPosts() {
  const confirm = useConfirm();
  const toast = useToast();
  const setStatus = useSetPostStatus();
  const update = useUpdatePost();
  const remove = useDeletePost();
  const { busy, each } = useBulkRun();
  const name = (p: AdminPost) => `"${p.title.length > 28 ? `${p.title.slice(0, 27)}…` : p.title}"`;

  const unpublishMany = async (posts: AdminPost[]): Promise<boolean> => {
    const live = posts.filter((p) => postState(p) !== 'draft');
    if (live.length === 0) {
      toast.info('Các bài đã chọn đều đang là nháp');
      return false;
    }
    const ok = await confirm(`Gỡ ${live.length} bài xuống nháp? Bài đang đăng không còn hiện trên trang tin tức, bài hẹn giờ không còn hẹn.`, {
      title: `Gỡ ${live.length} bài xuống nháp?`,
      confirmText: `Gỡ ${live.length} bài`,
    });
    if (!ok) return false;
    return each(live, name, (p) => setStatus.mutateAsync({ postId: p.id, published: false }), (n) => `Đã gỡ ${n} bài xuống nháp`);
  };

  const moveMany = async (posts: AdminPost[], category: PostCategory): Promise<boolean> => {
    const todo = posts.filter((p) => p.category !== category);
    if (todo.length === 0) {
      toast.info(`Các bài đã chọn đều đã ở mục ${POST_CATEGORY_LABELS[category]}`);
      return false;
    }
    const live = todo.filter((p) => p.status === 'PUBLISHED').length;
    if (live > 0) {
      const ok = await confirm(`Chuyển ${todo.length} bài sang mục ${POST_CATEGORY_LABELS[category]}? ${live} bài đang đăng, trang tin tức sẽ xếp chúng vào mục này.`, {
        title: 'Đổi loại bài',
        confirmText: `Chuyển ${todo.length} bài`,
      });
      if (!ok) return false;
    }
    return each(
      todo,
      name,
      (p) => update.mutateAsync({ postId: p.id, data: { title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, coverUrl: p.coverUrl ?? undefined, category } }),
      (n) => `Đã chuyển ${n} bài sang ${POST_CATEGORY_LABELS[category]}`,
    );
  };

  const deleteMany = async (posts: AdminPost[]): Promise<boolean> => {
    if (posts.length === 0) return false;
    const ok = await confirm(`Xoá hẳn ${posts.length} bài? Không khôi phục được.`, {
      title: `Xoá ${posts.length} bài viết?`,
      danger: true,
      confirmText: `Xoá ${posts.length} bài`,
    });
    if (!ok) return false;
    return each(posts, name, (p) => remove.mutateAsync(p.id), (n) => `Đã xoá ${n} bài viết`);
  };

  return { busy, unpublishMany, moveMany, deleteMany };
}
