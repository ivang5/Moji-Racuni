import useAuth from "./useAuth";

const useAuthUser = () => {
  const { user } = useAuth();
  const userRole = user?.role ?? null;
  const userId = user ? Number(user.user_id) : null;

  return {
    user,
    userRole,
    userId,
    username: user?.username ?? "",
    isAdmin: userRole === "ADMIN",
    isRegular: userRole === "REGULAR",
    isAuthenticated: user !== null,
  };
};

export default useAuthUser;
