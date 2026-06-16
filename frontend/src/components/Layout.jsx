import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { LogOut, BookOpen } from "lucide-react";

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navClass = ({ isActive }) =>
    `text-sm tracking-wide transition-colors duration-200 ${
      isActive
        ? "text-primary font-medium"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="min-h-screen bg-background paper-grain">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-background/80 border-b border-border no-print">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3" data-testid="brand-link">
            <BookOpen className="h-5 w-5 text-primary" strokeWidth={1.5} />
            <div>
              <div className="font-serif text-xl leading-none">Pulpit Log</div>
              <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground mt-0.5">
                sermon tracker
              </div>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-8">
            <NavLink to="/" end className={navClass} data-testid="nav-dashboard">
              Dashboard
            </NavLink>
            <NavLink to="/sermons" className={navClass} data-testid="nav-sermons">
              Sermons
            </NavLink>
          </nav>
          <div className="flex items-center gap-3">
            {user && user.name ? (
              <span className="hidden sm:inline text-sm text-muted-foreground" data-testid="user-name">
                {user.name}
              </span>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="rounded-sm"
              data-testid="logout-button"
            >
              <LogOut className="h-4 w-4 mr-1.5" strokeWidth={1.5} />
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-6 lg:px-10 py-10 lg:py-14">{children}</main>
    </div>
  );
}
