import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  KeyRound,
  PlugZap,
  Save,
  Shield,
  Terminal,
} from 'lucide-react';
import { api } from '../api';
import type { RuntimeSettings } from '../types';

interface SettingsViewProps {
  settings: RuntimeSettings | null;
  onSaveSettings: (
    payload: Partial<RuntimeSettings> & { api_key?: string; persist_to_env?: boolean }
  ) => Promise<void>;
}

const DEFAULT_MODELS: Record<string, string> = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  openai_compatible: 'llama-3.3-70b-versatile',
  ollama: 'llama3.1',
};

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSaveSettings }) => {
  const [mode, setMode] = useState('auto');
  const [provider, setProvider] = useState('gemini');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [persistEnv, setPersistEnv] = useState(true);
  const [timeoutSec, setTimeoutSec] = useState(20);
  const [preferDocker, setPreferDocker] = useState(true);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    connected: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (settings) {
      setMode(settings.novacode_mode);
      setProvider(settings.llm_provider);
      setModel(settings.llm_model);
      setBaseUrl(settings.llm_base_url ?? '');
      setTimeoutSec(settings.test_timeout_seconds);
      setPreferDocker(settings.prefer_docker_sandbox);
    }
  }, [settings]);

  const handleProviderChange = (next: string) => {
    setProvider(next);
    setModel(DEFAULT_MODELS[next] ?? 'gemini-2.5-flash');
    if (next === 'ollama' && !baseUrl) {
      setBaseUrl('http://127.0.0.1:11434/v1');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      novacode_mode: mode,
      llm_provider: provider,
      llm_model: model,
      llm_base_url: baseUrl,
      api_key: apiKey.trim() || undefined,
      persist_to_env: persistEnv,
      test_timeout_seconds: timeoutSec,
      prefer_docker_sandbox: preferDocker,
    });
    setApiKey('');
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleSaveAndTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await onSaveSettings({
        novacode_mode: mode === 'demo' ? 'auto' : mode,
        llm_provider: provider,
        llm_model: model,
        llm_base_url: baseUrl,
        api_key: apiKey.trim() || undefined,
        persist_to_env: persistEnv,
        test_timeout_seconds: timeoutSec,
        prefer_docker_sandbox: preferDocker,
      });
      setApiKey('');
      const res = await api.testAiConnection();
      setTestResult({
        connected: res.connected,
        message: res.connected
          ? `Connected to ${res.provider} (${res.model}): ${res.reply ?? 'OK'}`
          : res.error || 'Connection test failed.',
      });
    } catch (err) {
      setTestResult({
        connected: false,
        message: err instanceof Error ? err.message : 'Connection check failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleSave} className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-4">
        <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-400" />
            Connect Live AI Provider & Sandbox Settings
          </h2>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">Execution Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-slate-100"
            >
              <option value="auto">Auto (Live LLM if configured, else Demo Mode)</option>
              <option value="live">Force Live LLM API</option>
              <option value="demo">Force Deterministic Demo Mode</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">AI Provider</label>
            <select
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-slate-100"
            >
              <option value="gemini">Google Gemini (Free tier via AI Studio)</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="openai_compatible">OpenAI-Compatible (Groq / OpenRouter)</option>
              <option value="ollama">Ollama (Free Local LLM, no API key)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">Target Model ID</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">Pytest Timeout (seconds)</label>
            <input
              type="number"
              min={5}
              max={120}
              value={timeoutSec}
              onChange={(e) => setTimeoutSec(Number(e.target.value))}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-slate-100"
            />
          </div>

          {provider !== 'ollama' && (
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-slate-300 font-medium flex items-center justify-between">
                <span>API Key (Write-Only, Never Returned to Browser)</span>
                {settings?.has_api_key && (
                  <span className="text-[11px] text-emerald-400">Key currently stored on backend</span>
                )}
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={settings?.has_api_key ? '•••••••••••••••• (leave blank to keep existing key)' : 'Paste your Gemini / OpenAI / Anthropic API key'}
                className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-slate-100 placeholder:text-slate-500"
              />
            </div>
          )}

          {(provider === 'openai_compatible' || provider === 'ollama') && (
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-slate-300 font-medium">Endpoint Base URL</label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={provider === 'ollama' ? 'http://127.0.0.1:11434/v1' : 'https://api.groq.com/openai/v1'}
                className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-slate-100"
              />
            </div>
          )}
        </div>

        <div className="space-y-2 pt-1 text-xs text-slate-300">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={persistEnv}
              onChange={(e) => setPersistEnv(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800"
            />
            Persist provider & API key to gitignored backend <code className="text-blue-300">.env</code>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={preferDocker}
              onChange={(e) => setPreferDocker(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800"
            />
            Prefer isolated Docker container when Docker daemon is running
          </label>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
              testResult.connected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            {testResult.connected ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2.5">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Settings
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={handleSaveAndTest}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            <PlugZap className={`w-3.5 h-3.5 ${testing ? 'animate-pulse' : ''}`} />
            {testing ? 'Testing Connection...' : 'Save & Test Live AI'}
          </button>
        </div>
      </form>

      {/* Diagnostics */}
      <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-4 text-xs">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
          <Shield className="w-4 h-4 text-purple-400" />
          Environment & Security Status
        </h3>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0f1628] border border-slate-800">
            <span className="text-slate-300">Active AI Generation Mode</span>
            <span
              className={`font-mono font-semibold ${
                settings?.ai_mode === 'live_llm' ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {settings?.ai_mode === 'live_llm' ? `Live AI (${settings.llm_provider})` : 'Demo Mode (AST-Aware)'}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0f1628] border border-slate-800">
            <span className="text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-400" /> External API Key (.env)
            </span>
            <span className={settings?.has_api_key ? 'text-emerald-400' : 'text-slate-400'}>
              {settings?.has_api_key ? 'Configured on Backend' : 'Not Set (Using Demo Mode)'}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0f1628] border border-slate-800">
            <span className="text-slate-300">Docker Container Isolation</span>
            <span className={settings?.docker_available ? 'text-emerald-400' : 'text-amber-300'}>
              {settings?.docker_available ? 'Available' : 'Unavailable (Restricted Subprocess)'}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0f1628] border border-slate-800">
            <span className="text-slate-300 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-slate-400" /> GitHub Repo Import
            </span>
            <span className="text-emerald-400">
              {settings?.git_available ? 'Git CLI Ready' : 'HTTPS ZIP Archive Ready'}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#0f1628] border border-slate-800 space-y-2">
            <div className="text-slate-300 font-medium">Execution Language Toolchains</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Python (pytest)', ok: settings?.toolchains?.python ?? true },
                { label: 'C (zig cc → wasm32-wasi)', ok: settings?.toolchains?.c ?? false },
                { label: 'C++ (zig c++ → wasm32-wasi)', ok: settings?.toolchains?.cpp ?? false },
                { label: 'Java (JDK javac/java)', ok: settings?.toolchains?.java ?? false },
              ].map((tc) => (
                <div key={tc.label} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0b101d] border border-slate-800">
                  <span className="text-slate-300">{tc.label}</span>
                  <span className={tc.ok ? 'text-emerald-400 font-semibold' : 'text-rose-400'}>
                    {tc.ok ? 'Ready' : 'Missing'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {settings?.last_ai_error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 leading-relaxed">
            <strong>Last AI API Error:</strong> {settings.last_ai_error}
          </div>
        )}

        <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/25 text-slate-300 leading-relaxed">
          To switch from <code className="text-amber-300">demo</code> to <code className="text-emerald-300">live_llm</code> without
          paying for a subscription, paste a free-tier Google AI Studio Gemini API key on the left (or run local Ollama) and click{' '}
          <strong>Save &amp; Test Live AI</strong>.
        </div>
      </div>
    </div>
  );
};
