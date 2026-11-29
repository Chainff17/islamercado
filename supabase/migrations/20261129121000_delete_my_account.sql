-- Borrado de cuenta por el propio usuario (exigido por Términos/Privacidad).
-- Borra auth.users -> cascada: perfil, anuncios, mensajes, favoritos, carrito,
-- pedidos, preguntas, reseñas, suscripciones.
-- No se permite a: administradores (evita quedarse sin admin) ni cuentas suspendidas
-- (no deben poder borrar su sanción). Si la cuenta tiene 2FA, exige sesión aal2.
CREATE OR REPLACE FUNCTION public.delete_my_account(p_confirm text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(p_confirm, '') <> 'ELIMINAR' THEN
    RAISE EXCEPTION 'Escribe ELIMINAR para confirmar.' USING ERRCODE = '22023';
  END IF;
  IF public.has_admin_role(v_uid) THEN
    RAISE EXCEPTION 'Una cuenta de administrador no puede eliminarse desde aquí.' USING ERRCODE = '42501';
  END IF;
  IF public.is_banned(v_uid) THEN
    RAISE EXCEPTION 'Tu cuenta está suspendida. Escríbenos para solicitar su eliminación.' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.mfa_factors WHERE user_id = v_uid AND status = 'verified')
     AND coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' THEN
    RAISE EXCEPTION 'Confirma tu verificación en 2 pasos antes de eliminar la cuenta.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.users WHERE id = v_uid;
END $$;

REVOKE ALL ON FUNCTION public.delete_my_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account(text) TO authenticated;
