# language: es
@foro4 @uc1
Característica: Reserva de cita médica por el paciente
  Como paciente
  Quiero reservar una cita en un bloque horario disponible
  Para gestionar mi atención sin intervención manual

  Antecedentes:
    Dado que el paciente ha iniciado sesión en el portal
    Y existen los pacientes "P001", "P002" y "P003"
    Y existe el médico "Médico A"

  @positivo
  Escenario: Reservar un bloque horario disponible
    Dado que el bloque "A" está disponible a 7 días desde hoy a las "10:00"
    Cuando el paciente reserva el bloque "A" con el médico "Médico A"
    Entonces la cita queda registrada con estado "confirmado"
    Y el bloque "A" deja de estar disponible para nuevas reservas
    Y la creación se propaga a la agenda en tiempo real

  @negativo
  Escenario: Rechazar la reserva de un bloque ocupado
    Dado que el bloque "B" está ocupado por otra cita a 8 días desde hoy a las "11:00"
    Cuando el paciente intenta reservar el bloque "B" con el médico "Médico A"
    Entonces el sistema rechaza la operación por indisponibilidad
    Y no se crea una nueva cita en el bloque "B"

  @frontera @concurrencia
  Escenario: Evitar doble reserva cuando dos pacientes reservan el último bloque disponible
    Dado que existe un único bloque disponible "Z" a 13 días desde hoy a las "10:30"
    Y existen dos pacientes autenticados
    Cuando ambos pacientes intentan reservar simultáneamente el bloque "Z"
    Entonces solo una de las dos operaciones queda confirmada
    Y la otra operación es rechazada por indisponibilidad
    Y existe como máximo una cita activa en el bloque "Z"
