import { type Bank, type Member, type Settings } from '@hbac/contract';
interface Props {
    initialSettings: Settings | null;
    members: Member[];
    banks: Bank[];
    onMembersChanged: () => void;
}
export declare function SettingsTab({ initialSettings, members, banks, onMembersChanged }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=SettingsTab.d.ts.map