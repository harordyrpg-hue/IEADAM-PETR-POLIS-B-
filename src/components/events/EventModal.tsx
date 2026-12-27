import React, { useState, useEffect } from 'react';
import { X, Calendar, User, Tag, Image as ImageIcon } from 'lucide-react';
import { ChurchEvent } from '../../types.js';
import { api } from '../../services/api.js';
import { useApp } from '../../context/AppContext.js';

interface EventModalProps {
  event?: ChurchEvent | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const EVENT_CATEGORIES = [
  'Culto de Domingo',
  'Culto de Celebração',
  'Conferência',
  'Congresso',
  'Retiro',
  'Batismo',
  'Casamento',
  'Evento de Jovens',
  'Evento Infantil',
  'Evangelismo',
  'Ação Social',
];

export const EventModal: React.FC<EventModalProps> = ({
  event,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { notify, upsertLocalEvent, patchLocalEvent } = useApp();

  const [name, setName] = useState(event ? event.name : '');
  const [description, setDescription] = useState(event ? event.description : '');
  const [date, setDate] = useState(event ? event.date : new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(event?.time || '19:30');
  const [location, setLocation] = useState(event?.location || 'Templo Central');
  const [category, setCategory] = useState(event ? event.category : 'Culto de Domingo');
  const [responsibles, setResponsibles] = useState(event ? event.responsibles.join(', ') : '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(event ? event.name : '');
      setDescription(event ? event.description : '');
      setDate(event ? event.date : new Date().toISOString().split('T')[0]);
      setTime(event?.time || '19:30');
      setLocation(event?.location || 'Templo Central');
      setCategory(event ? event.category : 'Culto de Domingo');
      setResponsibles(event ? (event.responsibles || []).join(', ') : '');
    }
  }, [event, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) {
      notify('Preencha os campos obrigatórios', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      const parsedResponsibles = responsibles
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);

      if (event) {
        const updates = {
          name: name.trim(),
          description: description.trim(),
          date,
          time,
          location,
          category,
          responsibles: parsedResponsibles,
        };
        await api.updateEvent(event.id, updates);
        patchLocalEvent(event.id, updates);
        notify('Evento atualizado com sucesso!', 'success');
      } else {
        const created = await api.createEvent({
          name: name.trim(),
          description: description.trim(),
          date,
          time,
          location,
          category,
          coverUrl: '/assets/images/church_worship_stage_1790831714044.jpg',
          responsibles: parsedResponsibles,
        });
        upsertLocalEvent(created);
        notify('Novo evento da igreja criado com sucesso!', 'success');
      }

      onSuccess();
      onClose();
    } catch {
      notify('Erro ao salvar evento', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
      <div className="relative w-full max-w-md bg-ptb-card border border-ptb-border rounded-2xl shadow-2xl p-6 text-ptb-text text-xs animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-ptb-border">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-ptb-gold-text" />
            <span className="font-semibold text-sm">{event ? 'Editar Evento' : 'Novo Evento da Igreja'}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-ptb-text-secondary hover:text-ptb-text rounded-lg hover:bg-ptb-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="py-4 space-y-3.5">
          <div>
            <label className="block text-ptb-text-mid font-medium mb-1">Nome do Evento: *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Culto de Domingo — Celebração"
              className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-ptb-text-mid font-medium mb-1">Data: *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              />
            </div>

            <div>
              <label className="block text-ptb-text-mid font-medium mb-1">Categoria:</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-ptb-text-mid font-medium mb-1">Horário Específico:</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              />
            </div>

            <div>
              <label className="block text-ptb-text-mid font-medium mb-1">Local / Espaço:</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex: Templo Central"
                className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              />
            </div>
          </div>

          <div>
            <label className="block text-ptb-text-mid font-medium mb-1">Descrição / Observações:</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Cobertura de fotos do culto das 18h, gravação 4K e fotos dos batizados."
              className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold resize-none"
            />
          </div>

          <div>
            <label className="block text-ptb-text-mid font-medium mb-1">
              Responsáveis da Equipe (separados por vírgula):
            </label>
            <input
              type="text"
              value={responsibles}
              onChange={(e) => setResponsibles(e.target.value)}
              placeholder="Ex: Pedro Henrique, João, Equipe de Louvor"
              className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-ptb-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-semibold rounded-lg shadow-sm"
            >
              {event ? 'Atualizar Evento' : 'Criar Evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
