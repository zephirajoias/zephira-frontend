import axios from "axios";

// Sem Content-Type fixo aqui: o axios já usa "application/json" sozinho
// pra objetos comuns. Se a gente fixa esse header na instância, o axios
// para de detectar FormData automaticamente e converte uploads (imagem
// de produto/categoria) pra JSON quebrado em vez de multipart de verdade
// — foi exatamente esse o bug que impedia criar produto com imagem.
const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL,
  // O backend no Render (plano free) "dorme" depois de ficar um tempo sem
  // uso e pode levar bem mais de 1 minuto pra acordar na primeira chamada.
  // Sem um timeout, uma requisição parada fica com a tela em "Processando..."
  // pra sempre, sem nenhum aviso. 60s cobre até um cold start feio sem
  // deixar o usuário esperando pra sempre sem feedback nenhum.
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("zephira_token_admin");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Vários pontos do admin fazem `console.error(error)` com o erro do axios,
// e esse objeto carrega a requisição inteira: o corpo (senha no login, na
// troca de senha e no cadastro de admin) e o cabeçalho Authorization. Tira
// os dois antes de o erro chegar em quem chamou, pra nada disso parar no
// console do navegador.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.config) {
      error.config.data = undefined;
      if (error.config.headers) delete error.config.headers.Authorization;
    }
    return Promise.reject(error);
  },
);

export default api;
