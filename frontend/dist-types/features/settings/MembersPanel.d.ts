import { type Member } from '@hbac/contract';
interface Props {
    members: Member[];
    onMembersChanged: () => void;
}
/** Admin member roster: add, rename, invite, change role, deactivate. */
export declare function MembersPanel({ members, onMembersChanged }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=MembersPanel.d.ts.map