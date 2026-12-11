# language: es
@foro4 @uc4
Característica: Verificación de disponibilidad de bloques horarios
  Como sistema
  Quiero verificar en tiempo real si un bloque está libre, ocupado o bloqueado
  Para evitar dobles reservas antes de confirmar una operación de agendamiento

  Antecedentes:
    Dado existe el médico "Médico A"
    Y existen los pacientes "P001", "P002" y "P003"

  @positivo
  Escenario: Verificar que un bloque libre está disponible
    Dado que el bloque "A" está disponible a 7 días desde hoy a las "10:00"
    Cuando el sistema verifica la disponibilidad del bloque "A"
    Entonces el bloque "A" se reporta como disponible

  @negativo
  Escenario: Verificar que un bloque ocupado no está disponible
    Dado que el bloque "B" está ocupado por otra cita a 8 días desde hoy a las "11:00"
    Cuando el sistema verifica la disponibilidad del bloque "B"
    Entonces el bloque "B" se reporta como no disponible

  @negativo
  Escenario: Verificar que un bloque bloqueado no está disponible
    Dado que el bloque "C" está bloqueado a 9 días desde hoy a las "12:00"
    Cuando el sistema verifica la disponibilidad del bloque "C"
    Entonces el bloque "C" se reporta como no disponible

  @consistencia
  Escenario: Verificar la disponibilidad no altera la agenda
    Dado que el bloque "A" está disponible a 10 días desde hoy a las "10:00"
    Cuando el sistema verifica la disponibilidad del bloque "A"
    Entonces la agenda mantiene su estado consistente
