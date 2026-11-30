import { apiDateFormatter } from "../utils/utils";
import type { User as UserModel } from "../types/api";

type UserProps = {
  userInfo: UserModel;
};

const User = ({ userInfo }: UserProps) => {
  return (
    <div className="user">
      <h4 className="user__title">Korisnik #{userInfo.id}</h4>
      <div className="user__body">
        <p className="user__date u-fw-bold">
          Korisnik od: {apiDateFormatter(userInfo.date_joined)}
        </p>
        <div className="user__info">
          Status:{" "}
          <span
            className={
              userInfo.is_active ? "u-fw-bold u-c-green-4" : "u-fw-bold u-c-red"
            }
          >
            {userInfo.is_active ? "Aktivan" : "Blokiran"}
          </span>
        </div>
        <div className="user__info">
          Korisničko ime: <span className="u-fw-bold">{userInfo.username}</span>
        </div>
        <div className="user__info">
          Email: <span className="u-fw-bold">{userInfo.email}</span>
        </div>
      </div>
    </div>
  );
};

export default User;
