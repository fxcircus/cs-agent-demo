import React, { createContext, useContext, ReactNode } from 'react';

/**
 * Demo-mode auth provider.
 *
 * The production app uses Frontegg SSO (`@frontegg/react`) with OAuth redirects,
 * token refresh, and an Admin Portal. For the demo we hardcode a single user
 * so the app is instantly usable offline. The hook signatures intentionally
 * mirror Frontegg's so swapping back is a one-import change.
 */

export interface DemoUser {
  name: string;
  email: string;
  profilePictureUrl?: string;
  accessToken: string;
}

const DEMO_USER: DemoUser = {
  name: 'Roy Daniel',
  email: 'roy@demo.local',
  profilePictureUrl: undefined,
  accessToken: 'demo-access-token',
};

interface AuthContextValue {
  user: DemoUser;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: DEMO_USER,
  isAuthenticated: true,
  isLoading: false,
});

export const MockAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  return (
    <AuthContext.Provider value={{ user: DEMO_USER, isAuthenticated: true, isLoading: false }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

export const useLoginWithRedirect = () => {
  return () => {
    // No-op in demo mode. The production app redirects to Frontegg's hosted login.
  };
};

export const AdminPortal = {
  show: () => {
    // No-op. In production this opens Frontegg's Admin Portal for user/tenant management.
    // eslint-disable-next-line no-console
    console.info('[Demo] AdminPortal.show() is a no-op in demo mode.');
  },
};
