'use client';
// Endereços da versão antiga (retirada em dez/2026): levam para a tela equivalente do CRM novo, em /new.
import { useEffect } from 'react';

export default function Ir({ para }) {
  useEffect(() => { window.location.replace(para + window.location.search + window.location.hash); }, [para]);
  return <main style={{ padding: 24, textAlign: 'center' }}>Abrindo o CRM… <a href={para}>toque aqui</a> se não abrir.</main>;
}
