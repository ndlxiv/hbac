import type { Member } from '@hbac/contract';
import { type ReactNode } from 'react';
export interface AuthValue {
    token: string | null;
    member: Member | null;
    isAdmin: boolean;
    login: (token: string, member: Member) => void;
    logout: () => void;
    setMember: (member: Member) => void;
    /**
     * Rotate only the session token. The server re-issues one after a password
     * change (which revokes the old token version), so the current session
     * survives; the profile is unchanged.
     */
    setToken: (token: string) => void;
}
export declare function useAuth(): AuthValue;
export declare function AuthProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=auth.d.ts.map