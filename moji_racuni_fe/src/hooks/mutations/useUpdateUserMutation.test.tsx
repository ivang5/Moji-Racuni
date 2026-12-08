import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshSession } from "@/api/http";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import useUpdateUserMutation from "@/hooks/mutations/useUpdateUserMutation";
import { updateUser } from "@/services/userService";
import type { User } from "@/types/api";

vi.mock("@/services/userService", () => ({ updateUser: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  refreshSession: vi.fn().mockResolvedValue(undefined),
}));

const user = (id: number): User => ({
  id,
  username: `korisnik_${id}`,
  email: `korisnik${id}@example.com`,
  role: "REGULAR",
  date_joined: "2026-01-15T10:00:00+01:00",
  is_active: true,
  emailVerified: true,
  pendingEmail: "",
});

const renderMutation = () => {
  const auth: AuthContextValue = {
    user: { user_id: "1", username: "qa_admin", role: "ADMIN", exp: 0, iat: 0 },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  );
  return renderHook(() => useUpdateUserMutation(), { wrapper }).result;
};

const input = { username: "novo_ime", email: "novo@example.com" };

afterEach(() => {
  vi.clearAllMocks();
});

describe("useUpdateUserMutation", () => {
  it("posle izmene sopstvenog naloga osvežava token (novo korisničko ime)", async () => {
    vi.mocked(updateUser).mockResolvedValue(user(1));
    const result = renderMutation();

    await act(() => result.current.mutateAsync({ id: 1, input }));

    expect(refreshSession).toHaveBeenCalledTimes(1);
  });

  it("izmena tuđeg naloga (ADMIN) ne dira token", async () => {
    vi.mocked(updateUser).mockResolvedValue(user(2));
    const result = renderMutation();

    await act(() => result.current.mutateAsync({ id: 2, input }));

    expect(refreshSession).not.toHaveBeenCalled();
  });

  it("neuspešan refresh ne obara sačuvanu izmenu", async () => {
    vi.mocked(updateUser).mockResolvedValue(user(1));
    vi.mocked(refreshSession).mockRejectedValueOnce(new Error("mreža"));
    const result = renderMutation();

    await act(async () => {
      await expect(
        result.current.mutateAsync({ id: 1, input }),
      ).resolves.toEqual(user(1));
    });
  });
});
