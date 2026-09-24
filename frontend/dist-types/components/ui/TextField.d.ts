interface Props {
    label: string;
    val: string | number | undefined;
    onChange: (value: string) => void;
    type?: string;
}
/**
 * Settings text input.
 *
 * Declared at module scope on purpose: defining it inside SettingsTab would
 * create a new component type on every render, remounting the input and losing
 * focus on each keystroke.
 */
export declare function TextField({ label, val, onChange, type }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=TextField.d.ts.map