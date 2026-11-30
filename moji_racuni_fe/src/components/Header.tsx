import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { capitalize } from "../utils/utils";
import useAuth from "../hooks/useAuth";
import useAuthUser from "../hooks/useAuthUser";
import Logo from "../icons/logo/Logo_bg_color.svg";

type HeaderPage =
  "Home" | "Stats" | "Receipts" | "Companies" | "Users" | "Reports" | "Profile";

// Prijave REGULAR korisnika su deo profila ("Moje prijave"), pa je tada aktivan Profil
const getActivePage = (pathname: string, isRegular: boolean): HeaderPage => {
  if (pathname === "/statistika") return "Stats";
  if (pathname.startsWith("/racuni")) return "Receipts";
  if (pathname.startsWith("/preduzeca")) return "Companies";
  if (pathname.startsWith("/korisnici")) return "Users";
  if (pathname.startsWith("/prijave")) return isRegular ? "Profile" : "Reports";
  if (pathname === "/profil") return "Profile";
  return "Home";
};

const Header = () => {
  const { logout } = useAuth();
  const { userRole, username, isRegular, isAuthenticated } = useAuthUser();
  const { pathname } = useLocation();
  const [mobileNav, setMobileNav] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const activePage = getActivePage(pathname, isRegular);

  const handleMouseClick = useCallback((e: MouseEvent) => {
    const targetClassName =
      typeof (e.target as Element | null)?.className === "string"
        ? ((e.target as Element).className as string)
        : "";

    if (
      !targetClassName.startsWith("nav__") &&
      !targetClassName.startsWith("arrow")
    ) {
      setDropdownOpen(false);
    }
  }, []);

  useEffect(() => {
    window.addEventListener("click", handleMouseClick);

    return () => window.removeEventListener("click", handleMouseClick);
  }, [handleMouseClick]);

  const toggleMobileNav = () => {
    setMobileNav(!mobileNav);
  };

  return (
    <>
      {pathname !== "/prijava" && isAuthenticated && (
        <div data-legacy>
          <header className={mobileNav ? "header header--active" : "header"}>
            <div className="nav__wrapper u-py-1 u-px-2">
              <nav className="nav">
                <div className="nav__brand u-d-inline">
                  <Link
                    className="nav__logo"
                    to="/"
                    onClick={() => {
                      setDropdownOpen(false);
                    }}
                  >
                    <img className="nav__logo-img" src={Logo} alt="logo" />
                  </Link>
                  <span
                    className={
                      mobileNav
                        ? "nav__burger nav__burger--active"
                        : "nav__burger"
                    }
                    onClick={toggleMobileNav}
                  ></span>
                </div>
                <ul className="nav__list">
                  <li className="nav__list-item">
                    <Link
                      className={
                        activePage === "Home"
                          ? "nav__link nav__link--active"
                          : "nav__link"
                      }
                      data-content="Početna"
                      to="/"
                      onClick={() => {
                        setDropdownOpen(false);
                      }}
                    >
                      Početna
                    </Link>
                  </li>
                  <li className="nav__list-item">
                    <Link
                      className={
                        activePage === "Stats"
                          ? "nav__link nav__link--active"
                          : "nav__link"
                      }
                      data-content="Statistika"
                      to="/statistika"
                      onClick={() => {
                        setDropdownOpen(false);
                      }}
                    >
                      Statistika
                    </Link>
                  </li>
                  <li className="nav__list-item">
                    <Link
                      className={
                        activePage === "Receipts"
                          ? "nav__link nav__link--active"
                          : "nav__link"
                      }
                      data-content="Računi"
                      to="/racuni"
                      onClick={() => {
                        setDropdownOpen(false);
                      }}
                    >
                      Računi
                    </Link>
                  </li>
                  <li className="nav__list-item">
                    <Link
                      className={
                        activePage === "Companies"
                          ? "nav__link nav__link--active"
                          : "nav__link"
                      }
                      data-content="Preduzeća"
                      to="/preduzeca"
                      onClick={() => {
                        setDropdownOpen(false);
                      }}
                    >
                      Preduzeća
                    </Link>
                  </li>
                  {userRole === "ADMIN" && (
                    <li className="nav__list-item">
                      <Link
                        className={
                          activePage === "Users"
                            ? "nav__link nav__link--active"
                            : "nav__link"
                        }
                        data-content="Korisnici"
                        to="/korisnici"
                        onClick={() => {
                          setDropdownOpen(false);
                        }}
                      >
                        Korisnici
                      </Link>
                    </li>
                  )}
                  {userRole === "ADMIN" && (
                    <li className="nav__list-item">
                      <Link
                        className={
                          activePage === "Reports"
                            ? "nav__link nav__link--active"
                            : "nav__link"
                        }
                        data-content="Prijave"
                        to="/prijave"
                        onClick={() => {
                          setDropdownOpen(false);
                        }}
                      >
                        Prijave
                      </Link>
                    </li>
                  )}
                </ul>
                <div
                  className={
                    dropdownOpen
                      ? "nav__dropdown nav__dropdown--open"
                      : "nav__dropdown"
                  }
                >
                  <div
                    className="nav__dropdown-content"
                    onClick={() => setDropdownOpen(!dropdownOpen)}
                  >
                    <span
                      className={
                        activePage === "Profile"
                          ? "nav__link nav__link--active"
                          : "nav__link"
                      }
                      data-content={capitalize(username || "")}
                    >
                      {capitalize(username || "")}{" "}
                    </span>
                    <i className="arrow arrow--down"></i>
                  </div>
                  <div className="nav__dropdown-items">
                    <Link
                      className="nav__dropdown-item"
                      to="/profil"
                      onClick={() => {
                        setDropdownOpen(false);
                      }}
                    >
                      {" "}
                      Profil
                    </Link>
                    <div
                      className="nav__dropdown-item"
                      onClick={() => {
                        logout();
                        setDropdownOpen(false);
                      }}
                    >
                      Odjavi se
                    </div>
                  </div>
                </div>
              </nav>
            </div>
          </header>
          <div
            className={
              mobileNav ? "mobile-nav mobile-nav--active" : "mobile-nav"
            }
          >
            <ul className="mobile-nav__list">
              <li className="nav__list-item">
                <Link
                  className={
                    activePage === "Home"
                      ? "nav__link nav__link--active"
                      : "nav__link"
                  }
                  data-content="Početna"
                  to="/"
                  onClick={() => {
                    toggleMobileNav();
                  }}
                >
                  Početna
                </Link>
              </li>
              <li className="nav__list-item">
                <Link
                  className={
                    activePage === "Stats"
                      ? "nav__link nav__link--active"
                      : "nav__link"
                  }
                  data-content="Statistika"
                  to="/statistika"
                  onClick={() => {
                    toggleMobileNav();
                  }}
                >
                  Statistika
                </Link>
              </li>
              <li className="nav__list-item">
                <Link
                  className={
                    activePage === "Receipts"
                      ? "nav__link nav__link--active"
                      : "nav__link"
                  }
                  data-content="Računi"
                  to="/racuni"
                  onClick={() => {
                    toggleMobileNav();
                  }}
                >
                  Računi
                </Link>
              </li>
              <li className="nav__list-item">
                <Link
                  className={
                    activePage === "Companies"
                      ? "nav__link nav__link--active"
                      : "nav__link"
                  }
                  data-content="Preduzeća"
                  to="/preduzeca"
                  onClick={() => {
                    toggleMobileNav();
                  }}
                >
                  Preduzeća
                </Link>
              </li>
              {userRole === "ADMIN" && (
                <li className="nav__list-item">
                  <Link
                    className={
                      activePage === "Users"
                        ? "nav__link nav__link--active"
                        : "nav__link"
                    }
                    data-content="Korisnici"
                    to="/korisnici"
                    onClick={() => {
                      toggleMobileNav();
                    }}
                  >
                    Korisnici
                  </Link>
                </li>
              )}
              {userRole === "ADMIN" && (
                <li className="nav__list-item">
                  <Link
                    className={
                      activePage === "Reports"
                        ? "nav__link nav__link--active"
                        : "nav__link"
                    }
                    data-content="Prijave"
                    to="/prijave"
                    onClick={() => {
                      toggleMobileNav();
                    }}
                  >
                    Prijave
                  </Link>
                </li>
              )}
              <li>
                <div
                  className={
                    dropdownOpen
                      ? "mobile-nav__dropdown mobile-nav__dropdown--open"
                      : "mobile-nav__dropdown"
                  }
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                >
                  <span
                    className={
                      activePage === "Profile"
                        ? "nav__link nav__link--active"
                        : "nav__link"
                    }
                  >
                    {capitalize(username || "")}{" "}
                  </span>
                  <i className="arrow arrow--down"></i>
                  <div className="mobile-nav__dropdown-items">
                    <Link
                      className="mobile-nav__dropdown-item"
                      onClick={() => {
                        toggleMobileNav();
                      }}
                      to="/profil"
                    >
                      Profil
                    </Link>
                    <div
                      className="mobile-nav__dropdown-item"
                      onClick={() => {
                        logout();
                        setDropdownOpen(false);
                      }}
                    >
                      Odjavi se
                    </div>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
};

export default Header;
