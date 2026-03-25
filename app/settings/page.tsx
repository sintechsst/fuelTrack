'use client';

import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/hooks/use-auth';
import { User, Mail, Shield, LogOut, Bell } from 'lucide-react';

import Image from 'next/image';

export default function SettingsPage() {
  const { user, logout } = useAuth();

  return (
    <AppLayout>
      <div className="max-w-3xl space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-zinc-900">Configurações</h1>
          <p className="text-zinc-500">Gerencie sua conta e preferências.</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-zinc-100 overflow-hidden">
          <div className="p-6 border-b border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900">Informações do Perfil</h3>
          </div>
          <div className="p-6 space-y-6">
            <div className="flex items-center gap-6">
              <div className="w-20 h-20 rounded-2xl bg-zinc-100 flex items-center justify-center overflow-hidden relative">
                {user?.photoURL ? (
                  <Image src={user.photoURL} alt={user.displayName || ''} fill className="object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <User size={32} className="text-zinc-400" />
                )}
              </div>
              <div>
                <h4 className="text-xl font-bold text-zinc-900">{user?.displayName}</h4>
                <p className="text-zinc-500">{user?.email}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-sm font-bold text-zinc-700">Nome Completo</label>
                <div className="flex items-center gap-3 px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-600">
                  <User size={18} />
                  <span>{user?.displayName}</span>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-zinc-700">Endereço de E-mail</label>
                <div className="flex items-center gap-3 px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-600">
                  <Mail size={18} />
                  <span>{user?.email}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-zinc-100 overflow-hidden">
          <div className="p-6 border-b border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900">Preferências</h3>
          </div>
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-50 text-blue-500 rounded-lg">
                  <Bell size={20} />
                </div>
                <div>
                  <p className="font-bold text-zinc-900">Notificações Push</p>
                  <p className="text-sm text-zinc-500">Receba alertas sobre manutenção e abastecimentos.</p>
                </div>
              </div>
              <div className="w-12 h-6 bg-zinc-200 rounded-full relative cursor-pointer">
                <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow-sm" />
              </div>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-50 text-purple-500 rounded-lg">
                  <Shield size={20} />
                </div>
                <div>
                  <p className="font-bold text-zinc-900">Autenticação de Dois Fatores</p>
                  <p className="text-sm text-zinc-500">Adicione uma camada extra de segurança à sua conta.</p>
                </div>
              </div>
              <button className="text-sm font-bold text-emerald-500 hover:text-emerald-600">Ativar</button>
            </div>
          </div>
        </div>

        <div className="pt-4">
          <button 
            onClick={logout}
            className="flex items-center gap-2 text-red-500 font-bold hover:text-red-600 transition-colors"
          >
            <LogOut size={20} />
            Sair do FuelTrack
          </button>
        </div>
      </div>
    </AppLayout>
  );
}
