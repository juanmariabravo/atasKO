
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "alertas": {
                  Row: {
                    "comprobacion_id": number,"enviada_en": string,"id": number,"util": boolean | null
                  }
                  ComputedFields: never
                  Insert: {
                    "comprobacion_id": number,"enviada_en"?: string,"id"?: never,"util"?: boolean | null
                  }
                  Update: {
                    "comprobacion_id"?: number,"enviada_en"?: string,"id"?: never,"util"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "alertas_comprobacion_id_fkey"
      columns: ["comprobacion_id"]
isOneToOne: true
      referencedRelation: "comprobaciones"
      referencedColumns: ["id"]
    }
                  ]
                },"comprobaciones": {
                  Row: {
                    "comprobar_en": string,"error": string | null,"estado": string,"fecha": string,"id": number,"intentos": number,"reclamada_en": string | null,"salida_en": string,"terminada_en": string | null,"viaje_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comprobar_en": string,"error"?: string | null,"estado"?: string,"fecha": string,"id"?: never,"intentos"?: number,"reclamada_en"?: string | null,"salida_en": string,"terminada_en"?: string | null,"viaje_id": string
                  }
                  Update: {
                    "comprobar_en"?: string,"error"?: string | null,"estado"?: string,"fecha"?: string,"id"?: never,"intentos"?: number,"reclamada_en"?: string | null,"salida_en"?: string,"terminada_en"?: string | null,"viaje_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comprobaciones_viaje_id_fkey"
      columns: ["viaje_id"]
isOneToOne: false
      referencedRelation: "viajes"
      referencedColumns: ["id"]
    }
                  ]
                },"consumo": {
                  Row: {
                    "fecha": string,"peticiones": number,"proveedor": string,"rechazadas": number
                  }
                  ComputedFields: never
                  Insert: {
                    "fecha": string,"peticiones"?: number,"proveedor": string,"rechazadas"?: number
                  }
                  Update: {
                    "fecha"?: string,"peticiones"?: number,"proveedor"?: string,"rechazadas"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "consumo_proveedor_fkey"
      columns: ["proveedor"]
isOneToOne: false
      referencedRelation: "limites"
      referencedColumns: ["proveedor"]
    }
                  ]
                },"cuentas": {
                  Row: {
                    "creada_en": string,"id": string,"nombre": string,"plan": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creada_en"?: string,"id"?: string,"nombre": string,"plan"?: string,"tipo"?: string
                  }
                  Update: {
                    "creada_en"?: string,"id"?: string,"nombre"?: string,"plan"?: string,"tipo"?: string
                  }
                  Relationships: [
                    
                  ]
                },"dispositivos": {
                  Row: {
                    "id": string,"plataforma": string,"token_push": string,"ultima_actividad": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"plataforma": string,"token_push": string,"ultima_actividad"?: string,"usuario_id"?: string
                  }
                  Update: {
                    "id"?: string,"plataforma"?: string,"token_push"?: string,"ultima_actividad"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"horarios": {
                  Row: {
                    "dia": number | null,"fecha": string | null,"hora": string,"id": string,"viaje_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dia"?: number | null,"fecha"?: string | null,"hora": string,"id"?: string,"viaje_id": string
                  }
                  Update: {
                    "dia"?: number | null,"fecha"?: string | null,"hora"?: string,"id"?: string,"viaje_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "horarios_viaje_id_fkey"
      columns: ["viaje_id"]
isOneToOne: false
      referencedRelation: "viajes"
      referencedColumns: ["id"]
    }
                  ]
                },"limites": {
                  Row: {
                    "diario": number,"mensual": number,"proveedor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "diario": number,"mensual": number,"proveedor": string
                  }
                  Update: {
                    "diario"?: number,"mensual"?: number,"proveedor"?: string
                  }
                  Relationships: [
                    
                  ]
                },"miembros": {
                  Row: {
                    "cuenta_id": string,"rol": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cuenta_id": string,"rol"?: string,"usuario_id": string
                  }
                  Update: {
                    "cuenta_id"?: string,"rol"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "miembros_cuenta_id_fkey"
      columns: ["cuenta_id"]
isOneToOne: false
      referencedRelation: "cuentas"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "antelacion": number,"avisos_activos": boolean,"creado_en": string,"id": string,"idioma": string,"proveedor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "antelacion"?: number,"avisos_activos"?: boolean,"creado_en"?: string,"id": string,"idioma"?: string,"proveedor"?: string
                  }
                  Update: {
                    "antelacion"?: number,"avisos_activos"?: boolean,"creado_en"?: string,"id"?: string,"idioma"?: string,"proveedor"?: string
                  }
                  Relationships: [
                    
                  ]
                },"viajes": {
                  Row: {
                    "activo": boolean,"actualizado_en": string,"antelacion": number | null,"creado_en": string,"creado_por": string | null,"cuenta_id": string,"destino": string,"destino_encontrado": string | null,"destino_lat": number | null,"destino_lon": number | null,"id": string,"maximo": number,"minimo": number,"nombre": string,"origen": string,"origen_encontrado": string | null,"origen_lat": number | null,"origen_lon": number | null,"paradas": (string)[],"zona": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_en"?: string,"antelacion"?: number | null,"creado_en"?: string,"creado_por"?: string | null,"cuenta_id": string,"destino": string,"destino_encontrado"?: string | null,"destino_lat"?: number | null,"destino_lon"?: number | null,"id"?: string,"maximo": number,"minimo": number,"nombre": string,"origen": string,"origen_encontrado"?: string | null,"origen_lat"?: number | null,"origen_lon"?: number | null,"paradas"?: (string)[],"zona"?: string
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_en"?: string,"antelacion"?: number | null,"creado_en"?: string,"creado_por"?: string | null,"cuenta_id"?: string,"destino"?: string,"destino_encontrado"?: string | null,"destino_lat"?: number | null,"destino_lon"?: number | null,"id"?: string,"maximo"?: number,"minimo"?: number,"nombre"?: string,"origen"?: string,"origen_encontrado"?: string | null,"origen_lat"?: number | null,"origen_lon"?: number | null,"paradas"?: (string)[],"zona"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "viajes_cuenta_id_fkey"
      columns: ["cuenta_id"]
isOneToOne: false
      referencedRelation: "cuentas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "desfase":
{ Args: { "p_viaje_id": string }; Returns: string
                           },
"es_miembro":
{ Args: { "p_cuenta": string }; Returns: boolean
                           },
"estado_planificador":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"guardar_viaje":
{ Args: { "p_destino": string,"p_destino_encontrado"?: string,"p_destino_lat"?: number,"p_destino_lon"?: number,"p_horarios": Json,"p_id"?: string,"p_maximo": number,"p_minimo": number,"p_nombre": string,"p_origen": string,"p_origen_encontrado"?: string,"p_origen_lat"?: number,"p_origen_lon"?: number }; Returns: string
                           },
"lanzar_comprobaciones":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"limpiar_datos_antiguos":
{ Args: { "p_ahora"?: string }; Returns: number
                           },
"programar_viaje":
{ Args: { "p_desde"?: string,"p_viaje_id": string }; Returns: undefined
                           },
"proxima_salida":
{ Args: { "p_desde": string,"p_viaje_id": string }; Returns: {
              "fecha": string,"salida_en": string
            }[]
                           },
"reclamar_comprobaciones":
{ Args: { "p_ahora"?: string,"p_limite"?: number }; Returns: {
              "destino": string,"destino_lat": number,"destino_lon": number,"fecha": string,"id": number,"intentos": number,"maximo": number,"nombre": string,"origen": string,"origen_lat": number,"origen_lon": number,"paradas": (string)[],"proveedor": string,"salida_en": string,"usuario_id": string,"viaje_id": string
            }[]
                           },
"registrar_dispositivo":
{ Args: { "p_plataforma": string,"p_token": string }; Returns: undefined
                           },
"reservar_peticion":
{ Args: { "p_ahora"?: string,"p_peticiones"?: number,"p_proveedor": string }; Returns: {
              "alarma": string,"permitida": boolean
            }[]
                           },
"silenciar":
{ Args: { "p_ahora"?: string,"p_usuario": string,"p_viaje_id"?: string }; Returns: number
                           },
"silenciar_hoy":
{ Args: { "p_viaje_id"?: string }; Returns: number
                           },
"terminar_comprobacion":
{ Args: { "p_ahora"?: string,"p_error"?: string,"p_estado": string,"p_id": number }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
