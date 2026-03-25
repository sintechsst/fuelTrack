'use client';

import AppLayout from '@/components/AppLayout';
import { Plus, Fuel, Trash2, X, Calendar, Gauge, Droplets, DollarSign, Edit2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, orderBy, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Vehicle, FuelLog } from '@/lib/firebase-utils';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';

export default function FuelLogsPage() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [logs, setLogs] = useState<FuelLog[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<FuelLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logToDelete, setLogToDelete] = useState<string | null>(null);
  const [viewingLog, setViewingLog] = useState<FuelLog | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    vehicleId: '',
    date: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
    odometer: '',
    liters: '',
    pricePerLiter: '',
    fullTank: true
  });

  useEffect(() => {
    if (!user) return;

    const vQuery = query(collection(db, 'vehicles'), where('userId', '==', user.uid));
    const lQuery = query(collection(db, 'fuel_logs'), where('userId', '==', user.uid), orderBy('date', 'desc'));

    const unsubV = onSnapshot(vQuery, (snap) => {
      const vData = snap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle));
      setVehicles(vData);
      if (vData.length > 0 && !formData.vehicleId) {
        setFormData(prev => ({ ...prev, vehicleId: vData[0].id }));
      }
    });

    const unsubL = onSnapshot(lQuery, (snap) => {
      setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as FuelLog)));
      setLoading(false);
    });

    return () => {
      unsubV();
      unsubL();
    };
  }, [user, formData.vehicleId]);

  const handleOpenModal = (log?: FuelLog) => {
    if (log) {
      setEditingLog(log);
      setFormData({
        vehicleId: log.vehicleId,
        date: format(log.date.toDate(), "yyyy-MM-dd'T'HH:mm"),
        odometer: log.odometer.toString(),
        liters: log.liters.toString(),
        pricePerLiter: log.pricePerLiter.toString(),
        fullTank: log.fullTank
      });
    } else {
      setEditingLog(null);
      setFormData({
        vehicleId: vehicles.length > 0 ? vehicles[0].id : '',
        date: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        odometer: '',
        liters: '',
        pricePerLiter: '',
        fullTank: true
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const currentOdometer = Number(formData.odometer);
    const selectedVehicleLogs = logs
      .filter(l => l.vehicleId === formData.vehicleId && l.id !== editingLog?.id)
      .sort((a, b) => b.date.toMillis() - a.date.toMillis());

    // Validation: Odometer must be greater than previous log
    const prevLog = selectedVehicleLogs.find(l => l.date.toMillis() <= new Date(formData.date).getTime());
    if (prevLog && currentOdometer <= prevLog.odometer) {
      setError(`O odômetro deve ser maior que o registro anterior (${prevLog.odometer.toLocaleString()} km)`);
      return;
    }

    // Validation: Odometer must be less than next log (if any)
    const nextLog = [...selectedVehicleLogs].reverse().find(l => l.date.toMillis() > new Date(formData.date).getTime());
    if (nextLog && currentOdometer >= nextLog.odometer) {
      setError(`O odômetro deve ser menor que o registro posterior (${nextLog.odometer.toLocaleString()} km)`);
      return;
    }

    try {
      const totalCost = Number(formData.liters) * Number(formData.pricePerLiter);
      const logData = {
        ...formData,
        odometer: Number(formData.odometer),
        liters: Number(formData.liters),
        pricePerLiter: Number(formData.pricePerLiter),
        totalCost,
        date: Timestamp.fromDate(new Date(formData.date)),
        userId: user.uid,
        updatedAt: serverTimestamp()
      };

      if (editingLog) {
        await updateDoc(doc(db, 'fuel_logs', editingLog.id), logData);
      } else {
        await addDoc(collection(db, 'fuel_logs'), {
          ...logData,
          createdAt: serverTimestamp()
        });
      }

      setIsModalOpen(false);
      setEditingLog(null);
      setFormData({
        ...formData,
        odometer: '',
        liters: '',
        pricePerLiter: '',
      });
    } catch (error) {
      console.error('Error saving fuel log:', error);
    }
  };

  const handleDelete = (id: string) => {
    setLogToDelete(id);
  };

  const confirmDelete = async () => {
    if (!logToDelete) return;
    try {
      await deleteDoc(doc(db, 'fuel_logs', logToDelete));
      setLogToDelete(null);
    } catch (error) {
      console.error('Erro ao excluir registro:', error);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-zinc-900">Abastecimentos</h1>
            <p className="text-zinc-500">Acompanhe seu histórico de abastecimentos e custos.</p>
          </div>
          <button 
            disabled={vehicles.length === 0}
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={20} />
            Registrar Abastecimento
          </button>
        </div>

        {/* Logs Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-zinc-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-100">
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Data</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Veículo</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Odômetro</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Litros</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Custo Total</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {logs.map((log) => {
                  const vehicle = vehicles.find(v => v.id === log.vehicleId);
                  return (
                    <tr key={log.id} className="hover:bg-zinc-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-zinc-100 rounded-lg text-zinc-500">
                            <Calendar size={16} />
                          </div>
                          <span className="text-sm font-medium text-zinc-900">
                            {format(log.date.toDate(), 'MMM dd, yyyy')}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-zinc-900">
                          {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Unknown'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-sm text-zinc-600">
                          <Gauge size={14} />
                          {log.odometer.toLocaleString()} km
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-sm text-zinc-600">
                          <Droplets size={14} />
                          {log.liters} L
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-zinc-900">
                          R${log.totalCost.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => setViewingLog(log)}
                            className="p-2 text-zinc-400 hover:text-emerald-500 transition-colors"
                            title="Ver Detalhes"
                          >
                            <Plus size={18} />
                          </button>
                          <button 
                            onClick={() => handleOpenModal(log)}
                            className="p-2 text-zinc-400 hover:text-emerald-500 transition-colors"
                            title="Editar"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button 
                            onClick={() => handleDelete(log.id)}
                            className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                            title="Excluir"
                          >
                            <Trash2 size={14} />
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-zinc-500">
                      Nenhum registro de abastecimento encontrado. Comece registrando seu primeiro abastecimento!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal */}
        <AnimatePresence>
          {isModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsModalOpen(false)}
                className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden"
              >
                <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-zinc-900">
                    {editingLog ? 'Editar Abastecimento' : 'Registrar Abastecimento'}
                  </h2>
                  <button onClick={() => { setIsModalOpen(false); setError(null); }} className="text-zinc-400 hover:text-zinc-600">
                    <X size={24} />
                  </button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                  {error && (
                    <div className="p-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium rounded-xl">
                      {error}
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="text-sm font-bold text-zinc-700">Veículo</label>
                    <select 
                      required
                      className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                      value={formData.vehicleId}
                      onChange={e => setFormData({...formData, vehicleId: e.target.value})}
                    >
                      {vehicles.map(v => (
                        <option key={v.id} value={v.id}>{v.brand} {v.model}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Data e Hora</label>
                      <input 
                        required
                        type="datetime-local" 
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.date}
                        onChange={e => setFormData({...formData, date: e.target.value})}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Odômetro (km)</label>
                      <input 
                        required
                        type="number" 
                        placeholder="ex: 45000"
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.odometer}
                        onChange={e => setFormData({...formData, odometer: e.target.value})}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Litros</label>
                      <input 
                        required
                        type="number" 
                        step="0.01"
                        placeholder="ex: 45.5"
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.liters}
                        onChange={e => setFormData({...formData, liters: e.target.value})}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Preço por Litro</label>
                      <input 
                        required
                        type="number" 
                        step="0.001"
                        placeholder="ex: 5.45"
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.pricePerLiter}
                        onChange={e => setFormData({...formData, pricePerLiter: e.target.value})}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 py-2">
                    <input 
                      type="checkbox" 
                      id="fullTank"
                      className="w-4 h-4 text-emerald-500 rounded border-zinc-300 focus:ring-emerald-500"
                      checked={formData.fullTank}
                      onChange={e => setFormData({...formData, fullTank: e.target.checked})}
                    />
                    <label htmlFor="fullTank" className="text-sm font-medium text-zinc-700">Tanque Cheio</label>
                  </div>
                  <button 
                    type="submit"
                    className="w-full bg-emerald-500 text-white py-3 rounded-xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 mt-4"
                  >
                    Salvar Registro
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
        {/* Delete Confirmation Modal */}
        <AnimatePresence>
          {logToDelete && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setLogToDelete(null)}
                className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden p-6 text-center"
              >
                <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Trash2 size={32} />
                </div>
                <h3 className="text-xl font-bold text-zinc-900 mb-2">Excluir Abastecimento?</h3>
                <p className="text-zinc-500 mb-6">Esta ação não pode ser desfeita. O registro será removido permanentemente.</p>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setLogToDelete(null)}
                    className="flex-1 px-4 py-3 bg-zinc-100 text-zinc-600 rounded-xl font-bold hover:bg-zinc-200 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={confirmDelete}
                    className="flex-1 px-4 py-3 bg-red-500 text-white rounded-xl font-bold hover:bg-red-600 transition-colors shadow-lg shadow-red-500/20"
                  >
                    Excluir
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* View Details Modal */}
        <AnimatePresence>
          {viewingLog && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setViewingLog(null)}
                className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden"
              >
                <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-zinc-900">Detalhes do Abastecimento</h2>
                  <button onClick={() => setViewingLog(null)} className="text-zinc-400 hover:text-zinc-600">
                    <X size={20} />
                  </button>
                </div>
                <div className="p-6 space-y-4">
                  {[
                    { label: 'Veículo', value: vehicles.find(v => v.id === viewingLog.vehicleId)?.brand + ' ' + vehicles.find(v => v.id === viewingLog.vehicleId)?.model, icon: Car },
                    { label: 'Data', value: format(viewingLog.date.toDate(), 'dd/MM/yyyy HH:mm'), icon: Calendar },
                    { label: 'Odômetro', value: viewingLog.odometer.toLocaleString() + ' km', icon: Gauge },
                    { label: 'Litros', value: viewingLog.liters + ' L', icon: Droplets },
                    { label: 'Preço/L', value: 'R$' + viewingLog.pricePerLiter.toFixed(3), icon: DollarSign },
                    { label: 'Total', value: 'R$' + viewingLog.totalCost.toFixed(2), icon: DollarSign },
                    { label: 'Tanque Cheio', value: viewingLog.fullTank ? 'Sim' : 'Não', icon: Fuel },
                  ].map((item, i) => (
                    <div key={i} className="flex items-center justify-between py-2 border-b border-zinc-50 last:border-0">
                      <div className="flex items-center gap-2 text-zinc-500">
                        {/* @ts-ignore */}
                        <item.icon size={16} />
                        <span className="text-sm font-medium">{item.label}</span>
                      </div>
                      <span className="text-sm font-bold text-zinc-900">{item.value}</span>
                    </div>
                  ))}
                </div>
                <div className="p-6 bg-zinc-50">
                  <button 
                    onClick={() => setViewingLog(null)}
                    className="w-full bg-white border border-zinc-200 text-zinc-600 py-3 rounded-xl font-bold hover:bg-zinc-100 transition-colors"
                  >
                    Fechar
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
}
