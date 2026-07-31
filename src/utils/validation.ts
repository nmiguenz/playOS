import { z } from 'zod'

export const registerSchema = z.object({
  username: z
    .string()
    .min(3, 'Mínimo 3 caracteres')
    .max(20, 'Máximo 20 caracteres')
    .check(
      z.regex(/^[a-zA-Z0-9_]+$/, 'Solo letras, números y guión bajo'),
    ),
  first_name: z.string().min(1, 'Requerido'),
  last_name: z.string().min(1, 'Requerido'),
  email: z.email('Email inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
  date_of_birth: z.string().min(1, 'Requerido'),
  city: z.string().min(1, 'Requerido'),
  country: z.string().min(1, 'Requerido'),
  general_position: z.enum(['goalkeeper', 'defender', 'midfielder', 'forward']),
})

export const loginSchema = z.object({
  identifier: z.string().min(1, 'Requerido'),
  password: z.string().min(1, 'Requerido'),
})

// Used to finish a profile after Google sign-in (no email/password — Google handles those)
export const completeProfileSchema = z.object({
  username: z
    .string()
    .min(3, 'Mínimo 3 caracteres')
    .max(20, 'Máximo 20 caracteres')
    .check(z.regex(/^[a-zA-Z0-9_]+$/, 'Solo letras, números y guión bajo')),
  first_name: z.string().min(1, 'Requerido'),
  last_name: z.string().min(1, 'Requerido'),
  date_of_birth: z.string().min(1, 'Requerido'),
  city: z.string().min(1, 'Requerido'),
  country: z.string().min(1, 'Requerido'),
  general_position: z.enum(['goalkeeper', 'defender', 'midfielder', 'forward']),
})

export const createMatchSchema = z.object({
  match_date: z.string().min(1, 'Requerido'),
  start_time: z.string().min(1, 'Requerido'),
  estimated_duration_minutes: z.number({ error: 'Requerido' }).min(15, 'Mínimo 15 min').max(300, 'Máximo 300 min'),
  location_name: z.string().optional(),
  location_address: z.string().min(1, 'La dirección es requerida'),
  location_lat: z.number().optional(),
  location_lng: z.number().optional(),
  place_id: z.string().optional(),
  // Pares porque son dos equipos. La regla ya existía en el editor de cupos del
  // admin, pero faltaba acá.
  total_slots: z.number({ error: 'Requerido' })
    .min(2, 'Mínimo 2')
    .max(50, 'Máximo 50')
    .refine(n => n % 2 === 0, 'Tiene que ser un número par'),
  confirm_cutoff_hours: z.number().min(0, 'Mínimo 0').max(72, 'Máximo 72').optional(),
  event_id: z.string().check(z.uuid()).optional().or(z.literal('')),
})

export const createEventSchema = z.object({
  event_name: z.string().min(1, 'Requerido'),
  frequency: z.enum(['weekly', 'biweekly'], { error: 'Seleccioná la frecuencia' }),
  day_of_week: z.number({ error: 'Seleccioná el día' }).min(0).max(6),
  start_time: z.string().optional(),
  confirm_cutoff_hours: z.number().min(0, 'Mínimo 0').max(72, 'Máximo 72').optional(),
})

export type RegisterFormData = z.infer<typeof registerSchema>
export type LoginFormData = z.infer<typeof loginSchema>
export type CompleteProfileFormData = z.infer<typeof completeProfileSchema>
export type CreateMatchFormData = z.infer<typeof createMatchSchema>
export type CreateEventFormData = z.infer<typeof createEventSchema>
