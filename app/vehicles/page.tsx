'use client';

import AppLayout from '@/components/AppLayout';
import { Plus, Car, Trash2, Edit2, X } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Vehicle } from '@/lib/firebase-utils';
import { motion, AnimatePresence } from 'motion/react';

export default function VehiclesPage() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [loading, setLoading] = useState(true);

  // Form State
  const [formData, setFormData] = useState({
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    fuelType: 'Gasoline',
    tankCapacity: ''
  });

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'vehicles'), where('userId', '==', user.uid));
    const unsub = onSnapshot(q, (snap) => {
      setVehicles(snap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
      setLoading(false);
    });
    return () => unsub();
  }, [user]);

  const handleOpenModal = (vehicle?: Vehicle) => {
    if (vehicle) {
      setEditingVehicle(vehicle);
      setFormData({
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year,
        fuelType: vehicle.fuelType,
        tankCapacity: vehicle.tankCapacity.toString()
      });
    } else {
      setEditingVehicle(null);
      setFormData({
        brand: '',
        model: '',
        year: new Date().getFullYear(),
        fuelType: 'Gasoline',
        tankCapacity: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleOpenDetails = (vehicle: Vehicle) => {
    setSelectedVehicle(vehicle);
    setIsDetailsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      const vehicleData = {
        ...formData,
        year: Number(formData.year),
        tankCapacity: Number(formData.tankCapacity),
        userId: user.uid,
        updatedAt: serverTimestamp()
      };

      if (editingVehicle) {
        await updateDoc(doc(db, 'vehicles', editingVehicle.id), vehicleData);
      } else {
        await addDoc(collection(db, 'vehicles'), {
          ...vehicleData,
          createdAt: serverTimestamp()
        });
      }
      
      setIsModalOpen(false);
      setEditingVehicle(null);
      setFormData({
        brand: '',
        model: '',
        year: new Date().getFullYear(),
        fuelType: 'Gasoline',
        tankCapacity: ''
      });
    } catch (error) {
      console.error('Error saving vehicle:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este veículo? Todos os registros de combustível associados permanecerão, mas não estarão vinculados.')) {
      try {
        await deleteDoc(doc(db, 'vehicles', id));
      } catch (error) {
        console.error('Erro ao excluir veículo:', error);
      }
    }
  };

  return (
    <AppLayout>
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-zinc-900">Veículos</h1>
            <p className="text-zinc-500">Gerencie sua frota e detalhes dos veículos.</p>
          </div>
          <button 
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
          >
            <Plus size={20} />
            Adicionar Veículo
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {vehicles.map((vehicle) => (
            <motion.div 
              layout
              key={vehicle.id}
              className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100 group relative flex flex-col"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="p-3 bg-zinc-100 rounded-xl text-zinc-500">
                  <Car size={24} />
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={() => handleOpenModal(vehicle)}
                    className="p-2 text-zinc-400 hover:text-emerald-500 transition-colors"
                    title="Editar"
                  >
                    <Edit2 size={18} />
                  </button>
                  <button 
                    onClick={() => handleDelete(vehicle.id)} 
                    className="p-2 text-zinc-400 hover:text-red-500 transition-colors"
                    title="Excluir"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-zinc-900">{vehicle.brand} {vehicle.model}</h3>
                <p className="text-zinc-500 font-medium">{vehicle.year} • {vehicle.fuelType}</p>
              </div>
              <div className="mt-6 pt-6 border-t border-zinc-50 flex justify-between items-center">
                <div>
                  <p className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Capacidade do Tanque</p>
                  <p className="text-lg font-bold text-zinc-900">{vehicle.tankCapacity}L</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Status</p>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                    Ativo
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-zinc-50">
                <button 
                  onClick={() => handleOpenDetails(vehicle)}
                  className="w-full py-2 text-sm font-bold text-zinc-600 hover:text-emerald-600 transition-colors flex items-center justify-center gap-2"
                >
                  Ver Detalhes
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Details Modal */}
        <AnimatePresence>
          {isDetailsModalOpen && selectedVehicle && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsDetailsModalOpen(false)}
                className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden"
              >
                <div className="p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg">
                      <Car size={20} />
                    </div>
                    <h2 className="text-xl font-bold text-zinc-900">Detalhes do Veículo</h2>
                  </div>
                  <button onClick={() => setIsDetailsModalOpen(false)} className="text-zinc-400 hover:text-zinc-600">
                    <X size={24} />
                  </button>
                </div>
                <div className="p-8 space-y-6">
                  <div className="grid grid-cols-2 gap-8">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Marca</p>
                      <p className="text-lg font-bold text-zinc-900">{selectedVehicle.brand}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Modelo</p>
                      <p className="text-lg font-bold text-zinc-900">{selectedVehicle.model}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Ano</p>
                      <p className="text-lg font-bold text-zinc-900">{selectedVehicle.year}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Combustível</p>
                      <p className="text-lg font-bold text-zinc-900">{selectedVehicle.fuelType}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Capacidade do Tanque</p>
                      <p className="text-lg font-bold text-zinc-900">{selectedVehicle.tankCapacity} Litros</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Status</p>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                        Ativo
                      </span>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-zinc-100 flex gap-3">
                    <button 
                      onClick={() => {
                        setIsDetailsModalOpen(false);
                        handleOpenModal(selectedVehicle);
                      }}
                      className="flex-1 flex items-center justify-center gap-2 bg-zinc-100 text-zinc-900 py-3 rounded-xl font-bold hover:bg-zinc-200 transition-all"
                    >
                      <Edit2 size={18} />
                      Editar
                    </button>
                    <button 
                      onClick={() => setIsDetailsModalOpen(false)}
                      className="flex-1 bg-emerald-500 text-white py-3 rounded-xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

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
                    {editingVehicle ? 'Editar Veículo' : 'Adicionar Novo Veículo'}
                  </h2>
                  <button onClick={() => setIsModalOpen(false)} className="text-zinc-400 hover:text-zinc-600">
                    <X size={24} />
                  </button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Marca</label>
                      <input 
                        required
                        type="text" 
                        placeholder="ex: Toyota"
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.brand}
                        onChange={e => setFormData({...formData, brand: e.target.value})}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Modelo</label>
                      <input 
                        required
                        type="text" 
                        placeholder="ex: Corolla"
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.model}
                        onChange={e => setFormData({...formData, model: e.target.value})}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Ano</label>
                      <input 
                        required
                        type="number" 
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.year}
                        onChange={e => setFormData({...formData, year: Number(e.target.value)})}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-bold text-zinc-700">Combustível</label>
                      <select 
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                        value={formData.fuelType}
                        onChange={e => setFormData({...formData, fuelType: e.target.value})}
                      >
                        <option value="Gasoline">Gasolina</option>
                        <option value="Diesel">Diesel</option>
                        <option value="Ethanol">Etanol</option>
                        <option value="Electric">Elétrico</option>
                        <option value="Hybrid">Híbrido</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-bold text-zinc-700">Capacidade do Tanque (Litros)</label>
                    <input 
                      required
                      type="number" 
                      placeholder="ex: 50"
                      className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                      value={formData.tankCapacity}
                      onChange={e => setFormData({...formData, tankCapacity: e.target.value})}
                    />
                  </div>
                  <button 
                    type="submit"
                    className="w-full bg-emerald-500 text-white py-3 rounded-xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 mt-4"
                  >
                    Salvar Veículo
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
}
