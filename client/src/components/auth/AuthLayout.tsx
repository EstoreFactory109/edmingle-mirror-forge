import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Heart, BookOpen, Video } from 'lucide-react';

const PERKS = [
  { icon: Video, text: 'Live expert-led classes from home' },
  { icon: BookOpen, text: 'Curated prenatal learning paths' },
  { icon: Heart, text: 'Trusted by thousands of mothers' },
];

type AuthLayoutProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  /** Use a wider content column (for multi-field forms like signup). */
  wide?: boolean;
};

const AuthLayout = ({ title, subtitle, children, footer, wide = false }: AuthLayoutProps) => {
  return (
    <div className="h-screen flex overflow-hidden">
      {/* Brand panel — desktop */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-[42%] flex-col justify-between bg-gradient-to-br from-pregnancy101-primary via-pregnancy101-secondary to-pregnancy101-dark text-white p-10 xl:p-12 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute bottom-0 left-0 w-96 h-96 rounded-full bg-white/5 blur-3xl -translate-x-1/2 translate-y-1/2" />

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-3 group">
            <img
              src="/logo.jpg"
              alt="Pregnancy101"
              className="h-11 w-11 rounded-full object-cover ring-2 ring-white/30 group-hover:ring-white/50 transition-all"
            />
            <span className="text-xl font-bold tracking-tight">Pregnancy101</span>
          </Link>
        </div>

        <div className="relative z-10 space-y-8 my-12">
          <div>
            <h1 className="text-3xl xl:text-4xl font-bold leading-tight">
              Your journey to confident motherhood starts here
            </h1>
            <p className="mt-4 text-white/85 text-lg leading-relaxed max-w-md">
              Join live classes, connect with certified instructors, and learn at every stage of
              your pregnancy.
            </p>
          </div>

          <ul className="space-y-4">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <span className="flex-shrink-0 w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-sm font-medium">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-sm text-white/60">
          © {new Date().getFullYear()} Pregnancy101. All rights reserved.
        </p>
      </aside>

      {/* Form panel */}
      <div className="flex-1 flex flex-col h-screen min-h-0 bg-gradient-to-b from-pregnancy101-light/30 via-white to-white">
        {/* Mobile header */}
        <div className="lg:hidden px-6 pt-8 pb-4 text-center border-b border-gray-100 bg-white/80 backdrop-blur-sm">
          <Link to="/" className="inline-flex items-center gap-2">
            <img src="/logo.jpg" alt="Pregnancy101" className="h-9 w-9 rounded-full object-cover" />
            <span className="text-lg font-bold text-gray-900">Pregnancy101</span>
          </Link>
        </div>

        <div className="flex-1 min-h-0 flex items-start justify-center p-6 sm:p-8 lg:p-10 overflow-y-auto">
          <div className={`w-full my-auto ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
            <div className="mb-8 text-center lg:text-left">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">{title}</h2>
              <p className="mt-2 text-gray-600 text-sm sm:text-base">{subtitle}</p>
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-white p-6 sm:p-8 shadow-lg shadow-gray-200/50">
              {children}
            </div>

            <div className="mt-6 text-center text-sm">{footer}</div>

            <p className="mt-8 text-center lg:hidden">
              <Link to="/" className="text-sm text-gray-500 hover:text-pregnancy101-primary transition-colors">
                ← Back to home
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
