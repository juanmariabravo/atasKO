// Botón que muestra una hora ("08:00") o una fecha y abre el selector nativo del sistema.
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { tamaños, useColores } from "@/lib/tema";

const dosCifras = (n: number) => String(n).padStart(2, "0");

type Props =
  | { modo: "hora"; valor: string; onCambio: (hora: string) => void; etiqueta: string }
  | { modo: "fecha"; valor: string | null; onCambio: (fecha: string) => void; etiqueta: string; minimo: Date };

export function SelectorHora(props: Props) {
  const c = useColores();
  const [abierto, setAbierto] = useState(false);

  const actual = new Date();
  if (props.modo === "hora") {
    const [h, m] = props.valor.split(":").map(Number);
    actual.setHours(h, m, 0, 0);
  } else if (props.valor) {
    const [a, mes, d] = props.valor.split("-").map(Number);
    actual.setFullYear(a, mes - 1, d);
  }

  const texto =
    props.modo === "hora"
      ? props.valor
      : props.valor
        ? new Date(`${props.valor}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })
        : "Elegir fecha";

  function cambiar(evento: DateTimePickerEvent, fecha?: Date) {
    // En Android el selector se cierra solo al elegir o cancelar.
    if (Platform.OS === "android") setAbierto(false);
    if (evento.type !== "set" || !fecha) return;
    if (props.modo === "hora") props.onCambio(`${dosCifras(fecha.getHours())}:${dosCifras(fecha.getMinutes())}`);
    else props.onCambio(`${fecha.getFullYear()}-${dosCifras(fecha.getMonth() + 1)}-${dosCifras(fecha.getDate())}`);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${props.etiqueta}: ${texto}. Cambiar`}
        onPress={() => setAbierto(true)}
        style={[estilos.boton, { backgroundColor: c.superficie, borderColor: c.borde }]}
      >
        <Text style={[estilos.texto, { color: c.texto }]}>{texto}</Text>
      </Pressable>
      {abierto ? (
        <DateTimePicker
          value={actual}
          mode={props.modo === "hora" ? "time" : "date"}
          is24Hour
          minimumDate={props.modo === "fecha" ? props.minimo : undefined}
          onChange={cambiar}
        />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  boton: {
    minHeight: tamaños.alturaBoton,
    minWidth: 96,
    borderWidth: 1,
    borderRadius: tamaños.radio,
    paddingHorizontal: tamaños.espacio,
    alignItems: "center",
    justifyContent: "center",
  },
  texto: { fontSize: tamaños.cuerpo, fontWeight: "600" },
});
