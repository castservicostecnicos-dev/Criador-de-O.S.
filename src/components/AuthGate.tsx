import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { DEFAULT_EMPRESA_SEED } from '../shared/types';
import { CompanyLogo } from './CompanyLogo';

interface AuthGateProps {
  needsSetup: boolean;
  onAuthenticated: () => void;
}

export function AuthGate({ needsSetup, onAuthenticated }: AuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = password.trim();
    if (!trimmed) {
      setError('Digite a senha de acesso.');
      return;
    }
    if (needsSetup) {
      if (trimmed.length < 4) {
        setError('A senha precisa ter pelo menos 4 caracteres.');
        return;
      }
      if (trimmed !== confirmPassword.trim()) {
        setError('As senhas não conferem.');
        return;
      }
    }

    setLoading(true);
    try {
      if (needsSetup) {
        await api.setupPassword(trimmed);
      } else {
        await api.login(trimmed);
      }
      onAuthenticated();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível validar o acesso. Verifique sua conexão.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-800/30">
        <div className="bg-[#0A0A0A] px-6 py-7 flex flex-col items-center text-center">
          <CompanyLogo
            nome={DEFAULT_EMPRESA_SEED.nome_fantasia}
            subtitulo={DEFAULT_EMPRESA_SEED.subtitulo}
            primaryColor={DEFAULT_EMPRESA_SEED.cor_primaria}
          />
        </div>

        <div className="bg-[#D91B23] px-6 py-2.5 text-center">
          <p className="font-display font-bold tracking-[0.14em] text-white text-lg">
            SISTEMA MULTIEMPRESA
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="w-11 h-11 rounded-full bg-[#0F2942]/10 text-[#0F2942] flex items-center justify-center mx-auto">
              {needsSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <h1 className="text-lg font-bold text-[#0F2942]">
              {needsSetup ? 'Configurar senha inicial' : 'Acesso da equipe'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {needsSetup
                ? 'Defina a senha compartilhada da equipe. Em produção no Cloudflare, você também pode defini-la pela variável APP_PASSWORD.'
                : 'Digite a senha da equipe. Ela fica salva neste aparelho para você acessar mesmo em campo.'}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="alvo-password"
                className="block text-xs font-semibold text-[#0F2942] mb-1.5"
              >
                {needsSetup ? 'Nova senha da equipe' : 'Senha de acesso'}
              </label>
              <div className="relative">
                <input
                  id="alvo-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite a senha"
                  className="w-full min-h-[48px] pl-3.5 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#0F2942] focus:border-[#0F2942]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="alvo-password-confirm"
                  className="block text-xs font-semibold text-[#0F2942] mb-1.5"
                >
                  Confirmar senha
                </label>
                <input
                  id="alvo-password-confirm"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#0F2942] focus:border-[#0F2942]"
                />
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[50px] rounded-xl bg-[#D91B23] hover:bg-[#b3151b] disabled:opacity-60 text-white text-sm font-bold tracking-wide transition-colors cursor-pointer"
          >
            {loading
              ? 'Verificando...'
              : needsSetup
              ? 'Salvar senha e entrar'
              : 'Entrar no aplicativo'}
          </button>

          <p className="text-center text-xs text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
            Personalize logo, cores e dados de cada empresa em <strong>Cadastros → Empresas</strong>.
          </p>
        </form>
      </div>
    </div>
  );
}
