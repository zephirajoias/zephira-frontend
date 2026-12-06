"use client";

import type { Escolha } from "@/lib/personalizacao";
import React, { createContext, useContext, useEffect, useState } from "react";

export const chaveDoItem = (i: { CD_VARIACAO: number; chave?: string }) =>
  i.chave ?? String(i.CD_VARIACAO);

export interface CartItem {
  CD_VARIACAO: number;
  // Só em colar personalizável.
  chave?: string;
  personalizacao?: Escolha;
  slug: string;
  nome: string;
  tamanho: string;
  preco: number;
  imagem: string;
  quantidade: number;
  estoqueDisponivel: number;
}

interface CartContextType {
  items: CartItem[];
  addToCart: (item: Omit<CartItem, "quantidade">, quantidade?: number) => void;
  removeFromCart: (chave: string) => void;
  updateQuantity: (chave: string, qtd: number) => void;
  clearCart: () => void;
  totalItems: number;
  totalPrice: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hidratado, setHidratado] = useState(false);

  // Carregar carrinho do localStorage ao iniciar
  useEffect(() => {
    const savedCart = localStorage.getItem("zephira_cart");
    if (savedCart) setItems(JSON.parse(savedCart));
    setHidratado(true);
  }, []);

  // Salvar no localStorage sempre que mudar (depois da hidratação inicial)
  useEffect(() => {
    if (hidratado) {
      localStorage.setItem("zephira_cart", JSON.stringify(items));
    }
  }, [items, hidratado]);

  const addToCart = (
    item: Omit<CartItem, "quantidade">,
    quantidade = 1,
  ) => {
    setItems((prev) => {
      const existente = prev.find((i) => chaveDoItem(i) === chaveDoItem(item));
      if (existente) {
        return prev.map((i) =>
          chaveDoItem(i) === chaveDoItem(item)
            ? {
                ...i,
                quantidade: Math.min(
                  i.quantidade + quantidade,
                  i.estoqueDisponivel,
                ),
              }
            : i,
        );
      }
      return [...prev, { ...item, quantidade }];
    });
  };

  const removeFromCart = (chave: string) => {
    setItems((prev) => prev.filter((i) => chaveDoItem(i) !== chave));
  };

  const updateQuantity = (chave: string, qtd: number) => {
    if (qtd < 1) return;
    setItems((prev) =>
      prev.map((i) =>
        chaveDoItem(i) === chave
          ? { ...i, quantidade: Math.min(qtd, i.estoqueDisponivel) }
          : i,
      ),
    );
  };

  // Apaga também o salvo no navegador: quem chama (ex: /minha-conta ao
  // voltar do pagamento) pode rodar antes do carrinho ser recarregado, e aí
  // o carregamento traria os itens de volta.
  const clearCart = () => {
    try {
      localStorage.removeItem("zephira_cart");
    } catch {}
    setItems([]);
  };

  const totalItems = items.reduce((acc, i) => acc + i.quantidade, 0);
  const totalPrice = items.reduce(
    (acc, i) => acc + i.preco * i.quantidade,
    0,
  );

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        totalItems,
        totalPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context)
    throw new Error("useCart deve ser usado dentro de um CartProvider");
  return context;
};
