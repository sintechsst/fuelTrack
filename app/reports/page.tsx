'use client';

import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/hooks/use-auth';
import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Vehicle, FuelLog } from '@/lib/firebase-utils';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { format, startOfMonth, endOfMonth, eachMonthOfInterval, subMonths, isSameMonth } from 'date-fns';

export default function ReportsPage() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const vQuery = query(collection(db, 'vehicles'), where('userId', '==', user.uid));
    const lQuery = query(collection(db, 'fuel_logs'), where('userId', '==', user.uid), orderBy('date', 'desc'));

    const unsubV = onSnapshot(vQuery, (snap) => {
      setVehicles(snap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
    });

    const unsubL = onSnapshot(lQuery, (snap) => {
      setFuelLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as FuelLog)));
      setLoading(false);
    });

    return () => {
      unsubV();
      unsubL();
    };
  }, [user]);

  // Monthly Spending Data
  const getMonthlySpending = () => {
    const last6Months = eachMonthOfInterval({
      start: subMonths(new Date(), 5),
      end: new Date()
    });

    return last6Months.map(month => {
      const monthLogs = fuelLogs.filter(log => isSameMonth(log.date.toDate(), month));
      const total = monthLogs.reduce((acc, log) => acc + log.totalCost, 0);
      return {
        name: format(month, 'MMM'),
        total: parseFloat(total.toFixed(2))
      };
    });
  };

  // Spending by Vehicle
  const getSpendingByVehicle = () => {
    return vehicles.map(v => {
      const vLogs = fuelLogs.filter(log => log.vehicleId === v.id);
      const total = vLogs.reduce((acc, log) => acc + log.totalCost, 0);
      return {
        name: `${v.brand} ${v.model}`,
        value: parseFloat(total.toFixed(2))
      };
    }).filter(v => v.value > 0);
  };

  // Spending by Fuel Type
  const getSpendingByFuelType = () => {
    const spending: { [key: string]: number } = {};
    
    fuelLogs.forEach(log => {
      const vehicle = vehicles.find(v => v.id === log.vehicleId);
      if (vehicle) {
        const fuelType = vehicle.fuelType;
        spending[fuelType] = (spending[fuelType] || 0) + log.totalCost;
      }
    });

    return Object.entries(spending).map(([name, value]) => ({
      name,
      value: parseFloat(value.toFixed(2))
    })).sort((a, b) => b.value - a.value);
  };

  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899', '#06b6d4'];

  return (
    <AppLayout>
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-zinc-900">Relatórios</h1>
          <p className="text-zinc-500">Análise detalhada das suas despesas com combustível.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Monthly Spending Bar Chart */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900 mb-6">Gastos Mensais</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={getMonthlySpending()}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f4f4f5" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                    dy={10}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                  />
                  <Tooltip 
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: number) => [`R$${value.toFixed(2)}`, 'Gasto']}
                  />
                  <Bar dataKey="total" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Spending by Vehicle Pie Chart */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900 mb-6">Gastos por Veículo</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={getSpendingByVehicle()}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {getSpendingByVehicle().map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: number) => [`R$${value.toFixed(2)}`, 'Gasto']}
                  />
                  <Legend verticalAlign="bottom" height={36}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Spending by Fuel Type Pie Chart */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900 mb-6">Gastos por Tipo de Combustível</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={getSpendingByFuelType()}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {getSpendingByFuelType().map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: number) => [`R$${value.toFixed(2)}`, 'Gasto']}
                  />
                  <Legend verticalAlign="bottom" height={36}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Summary Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-zinc-100 overflow-hidden">
          <div className="p-6 border-b border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900">Resumo de Desempenho dos Veículos</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-100">
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Veículo</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Total KM</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Total Litros</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Consumo Médio</th>
                  <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">Custo Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {vehicles.map(v => {
                  const vLogs = fuelLogs.filter(log => log.vehicleId === v.id).sort((a, b) => a.date.toMillis() - b.date.toMillis());
                  if (vLogs.length < 2) return null;

                  const totalDistance = vLogs[vLogs.length - 1].odometer - vLogs[0].odometer;
                  const totalLiters = vLogs.slice(1).reduce((acc, log) => acc + log.liters, 0);
                  const totalCost = vLogs.reduce((acc, log) => acc + log.totalCost, 0);
                  const avgConsumption = totalLiters > 0 ? totalDistance / totalLiters : 0;

                  return (
                    <tr key={v.id} className="hover:bg-zinc-50 transition-colors">
                      <td className="px-6 py-4 font-bold text-zinc-900">{v.brand} {v.model}</td>
                      <td className="px-6 py-4 text-sm text-zinc-600">{totalDistance.toLocaleString()} km</td>
                      <td className="px-6 py-4 text-sm text-zinc-600">{totalLiters.toFixed(2)} L</td>
                      <td className="px-6 py-4 text-sm font-bold text-emerald-600">{avgConsumption.toFixed(2)} km/L</td>
                      <td className="px-6 py-4 text-sm font-bold text-zinc-900">R${totalCost.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
