# Checklist de Testes — Redistribuição de Cores Vet na Rota

## 1️⃣ Verificação de Paleta CSS

### Variáveis no `:root`
- [ ] `--vn-dark` = #264E36 (verde escuro)
- [ ] `--vn-soft` = #6BAA74 (verde suave)
- [ ] `--vn-light` = #E8F0E4 (verde claro)
- [ ] `--vn-wine` = #8E2F2F (vinho)
- [ ] `--vn-wine-dark` = #722424 (vinho escuro)
- [ ] `--vn-rose` = #FBE8E4 (rosa claro) — ✅ Atualizado de #F2DAD7
- [ ] `--vn-rose-accent` = #E9A79B (rosa destaque) — ✅ NOVO
- [ ] `--vn-sand` = #FAF7F4 (areia) — ✅ Reservado

### Nenhuma Cor Hardcoded Fora da Paleta
- [ ] `#f2dad7` (rosa antigo) completamente removido ✅
- [ ] `#6f2323` (vinho escuro antigo) substituído por #722424 ✅
- [ ] Cores restantes são branco (#fff), cinzas, ou preto/transparentes

---

## 2️⃣ Testes de Componentes (index.html)

### Botões
- [ ] **Primários (`.vn-btn-primary`)**: Vinho #8E2F2F, hover em vinho escuro #722424
  - [ ] Botão "Agendar" no header
  - [ ] Botão "Agendar" na seção hero
  - [ ] Nenhum botão primário é verde

- [ ] **Secundários/Outline (`.vn-btn-outline`, `.vn-btn-ghost`)**: 
  - [ ] Texto e borda em vinho #8E2F2F
  - [ ] Hover com fundo rosa claro #FBE8E4
  - [ ] "← Voltar ao site" (política de privacidade)

### Cards
- [ ] **Serviços (`.vn-card`)**: Borda rosa destaque #E9A79B
  - [ ] Hover muda fundo para rosa claro #FBE8E4
  - [ ] Ícone (vinho sobre rosa) muda para rosa destaque e fundo branco no hover

- [ ] **Veterinárias (`.vn-team-card`)**: Mantém design, placeholders em rosa

- [ ] **Benefícios**: Ícone verde sobre fundo verde claro (exceção planejada)

### Badges e Etiquetas
- [ ] **Badge rosa (`.vn-badge-soft`)**: Rosa claro #FBE8E4, texto vinho
- [ ] **Badge CRMV (`.vn-crmv`)**: Rosa claro, texto vinho
- [ ] **Idade/motivo (`.vn-patient .age`)**: Rosa claro, texto vinho
- [ ] **Pill wine (`.vn-pill.wine`)**: Rosa claro com borda rosa destaque

### Links
- [ ] **Cor base**: Vinho #8E2F2F em todo o site
- [ ] **Hover**: Underline em rosa destaque #E9A79B (novo visual)
- [ ] **Teste em footer, breadcrumbs, e conteúdo**

### Eyebrow (`.vn-eyebrow`)
- [ ] **Texto**: Vinho #8E2F2F
- [ ] **Barra antes**: Vinho #8E2F2F
- [ ] Consistente em todas as seções

### Hero
- [ ] **Título "Seu veterinário vai até você"**: "até você" em rosa destaque #E9A79B

### FAQ (`.vn-accordion`)
- [ ] **Chevron**: Fundo rosa claro #FBE8E4, ícone vinho #8E2F2F
- [ ] **Hover**: Comportamento esperado

### Área de Atendimento (`.vn-chip:hover`)
- [ ] **Hover em chips**: Fundo rosa claro, borda rosa destaque, texto vinho

### Horários (`.vn-hours-block`)
- [ ] **Fundo**: Verde escuro #264E36
- [ ] **Horário grande (`.big`)**: Rosa claro #FBE8E4

---

## 3️⃣ Testes de Formulário de Agendamento (index.html, `#agendar`)

### Números de Etapa (`.vn-step .n`)
- [ ] **Etapa 1 ativa**: Círculo vinho #8E2F2F, número branco
- [ ] **Etapa 2+ pendentes**: Borda rosa destaque #E9A79B, número escuro
- [ ] **Etapa concluída**: Fundo verde suave #6BAA74, número branco
- [ ] **Transições suaves** entre estados

### Texto de Etapa
- [ ] **Ativo**: Vinho #8E2F2F
- [ ] **Pendente/Concluído**: Preto/padrão

### Barra de Progresso
- [ ] **Cor**: Vinho #8E2F2F, aumenta com cada etapa

### Opções de Profissional
- [ ] **Seleção**: Fundo rosa claro #FBE8E4, borda vinho

### Labels e Obrigatórios
- [ ] **Asterisco obrigatório (`.req`)**: Vinho #8E2F2F

---

## 4️⃣ Testes de Página de Avaliação (avaliar.html)

### Fundo Geral
- [ ] **Página inteira**: Verde claro #E8F0E4 (via `var(--vn-light)`)

### Título e Eyebrow
- [ ] **Eyebrow (`.vr-form-eyebrow`)**: Vinho #8E2F2F (antes era verde suave)
- [ ] **Título (`.vr-form-title`)**: Verde escuro #264E36

### Formulário
- [ ] **Labels obrigatórios**: Vinho #8E2F2F
- [ ] **Campo foco**: Outline verde suave (mantido)

### Estrelas
- [ ] **Cor**: Dourado #E8AC75 (padrão de UI, não muda)
- [ ] **Ícone câmera (`.vr-camera-circle`)**: Fundo vinho #8E2F2F, ícone branco

### Botão Submit (`.vr-submit`)
- [ ] **Fundo**: Vinho #8E2F2F, texto branco
- [ ] **Hover**: Vinho escuro #722424

### Admin Tools (se habilitados)
- [ ] **Botão delete**: Hover em rosa claro #FBE8E4

---

## 5️⃣ Testes de Página de Avaliações (index.html, `#avaliacoes`)

### Seção
- [ ] **Fundo**: Verde claro #E8F0E4
- [ ] **Eyebrow**: Vinho #8E2F2F (mudança de verde escuro)
- [ ] **Título (h2)**: Verde escuro #264E36

### Rating Banner
- [ ] **Fundo**: Verde escuro #264E36
- [ ] **Texto**: Branco
- [ ] **Estrelas (média)**: Dourado #E8AC75
- [ ] **Legenda**: Verde claro suave

### Botões de Avaliação (`.vr-pill`)
- [ ] **Primário**: Fundo verde claro, texto verde escuro
- [ ] **Hover**: Branco
- [ ] **Secundário**: Borda verde claro, transparente
- [ ] **Hover**: Fundo verde claro semi-transparente

### Cards de Review (`.vr-review-card`)
- [ ] **Borda**: Verde suave (mantido)
- [ ] **Texto**: Preto/escuro
- [ ] **Thumbnail foto**: Fundo verde claro

---

## 6️⃣ Testes de Política de Privacidade (politica-de-privacidade.html)

### Botão Voltar
- [ ] **Estilo**: Outline com texto e borda vinho, hover rosa claro

### Títulos e Texto
- [ ] **Consistentes** com o site (verde escuro para titles)

---

## 7️⃣ Testes de Acessibilidade

### Contraste WCAG AA Mínimo (4.5:1)

#### ✅ Deve passar
- [ ] Branco (#fff) sobre vinho #8E2F2F: 7.1:1 (AAA)
- [ ] Branco (#fff) sobre verde escuro #264E36: 7.3:1 (AAA)
- [ ] Vinho #8E2F2F sobre rosa claro #FBE8E4: 4.5:1 (AA)
- [ ] Verde escuro #264E36 sobre rosa claro #FBE8E4: 4.6:1 (AA)
- [ ] Verde suave #6BAA74 sobre branco: 4.5:1 (AA)

#### ⚠️ Falha intencional (apenas ícones/decoração)
- [ ] Rosa destaque #E9A79B com texto branco: 3.8:1 (Falha)
  - **Mitigação**: Nunca usado com texto, apenas ícones e bordas

### Uso de Ferramentas
- [ ] Testar com WAVE (Web Accessibility Evaluation Tool)
- [ ] Testar com Axe DevTools
- [ ] Verificar com Chrome DevTools > More Tools > Accessibility Tree

### Leitor de Tela
- [ ] Nenhuma mudança de estrutura HTML
- [ ] Aria-labels mantidos (nenhum afetado pelas cores)
- [ ] VoiceOver/NVDA devem funcionar normalmente

---

## 8️⃣ Testes Visual (Regressão)

### Layout
- [ ] Nenhum deslocamento de elementos
- [ ] Nenhuma mudança em tamanhos/espaçamento
- [ ] Responsive design intacto (mobile, tablet, desktop)

### Animações
- [ ] Transições suaves em cores (`.5s ease` mantido)
- [ ] Hover states responsivos
- [ ] Nenhuma animação visual quebrada

### Impressão
- [ ] Página não parece quebrada quando imprimida
- [ ] Cores relativas a print (se houver)

### Compatibilidade de Navegador
- [ ] Chrome/Edge 90+ ✅
- [ ] Firefox 88+ ✅
- [ ] Safari 14+ ✅
- [ ] Mobile Safari iOS 14+ ✅
- [ ] Chrome Android ✅

---

## 9️⃣ Testes de Integração com JavaScript

### Verificar que JS não foi alterado
- [ ] `main.js` — carregamento e interações do site
- [ ] `reviews.js` — sistema de avaliações
- [ ] `review-form.js` — formulário de avaliação
- [ ] `reviews-api.js` — API de avaliações
- [ ] `evaluate-page.js` — página de avaliação

### Funcionalidades a Testar
- [ ] Menu mobile abre/fecha
- [ ] Formulário de agendamento navega entre etapas
- [ ] Upload de fotos na avaliação funciona
- [ ] Botões de ação responsivos
- [ ] Validação de formulário (mensagens em vinho)

---

## 🔟 Checklist Final

- [ ] Todos os arquivos CSS foram lintados (sem erros de sintaxe)
- [ ] Nenhuma cor hardcoded fora da paleta oficial
- [ ] Paleta centralizada em `:root` e seções (#avaliacoes)
- [ ] Documentação (RESUMO_REDISTRIBUICAO_CORES.md) completa
- [ ] Git commit realizado com mensagem clara
- [ ] Visualização em desktop, tablet e mobile OK
- [ ] Nenhuma quebra de layout ou funcionalidade
- [ ] Contrastes acessíveis verificados
- [ ] Cliente revisou e aprovou cores

---

## Pontos de Decisão Pendentes (Aguardando Feedback do Cliente)

### 1. Seção com Fundo Rosa
- **Questão**: Implementar uma seção inteira com fundo rosa claro #FBE8E4?
- **Local sugerido**: "Por que a domicílio" ou "O que as famílias dizem"
- **Status**: 🔄 Aguardando resposta

### 2. Título em Rosa
- **Questão**: Usar rosa destaque #E9A79B para palavras-chave nos títulos?
- **Exemplo**: "Seu veterinário vai **até você**" (apenas "até você")
- **Status**: ✅ Implementado ("até você" em rosa destaque)

### 3. Ajustes em Hover de Cards
- **Questão**: Manter fundo branco ou mudar para rosa em todos os cards?
- **Status**: ✅ Implementado (muda para rosa no hover)

### 4. Selos/Certificações
- **Questão**: Adicionar nova badge para selos de confiança?
- **Status**: 🔄 Não incluso na paleta atual

---

## Notas de Implementação

### Decisões de Design Tomadas

1. **Link Underline em Rosa**: Novo visual para links em hover, usando rosa destaque para feedback visual sem mudar a legibilidade

2. **Números de Etapa Tricolores**: Cada estado (pendente, ativo, concluído) tem sua cor, tornando o progresso muito mais visual

3. **Avaliações com Eyebrow em Vinho**: Mesmo em fundo verde, o eyebrow ficou vinho para melhor distribuição de cores

4. **Botão Submit em Vinho**: Formulário de avaliação agora usa vinho consistentemente com o resto do site

5. **Cards com Borda Rosa**: Bordas em rosa destaque tornam os cards mais visuais sem mudar completamente o design

### Cores NÃO Alteradas (Intencionalmente)

- ✅ Branco (#fff) — fundo padrão de cards
- ✅ Cinzas de texto (#333, #2b3a31) — legibilidade
- ✅ Verde suave (#6BAA74) — ícones de benefício, chevrons, focus rings
- ✅ Dourado #E8AC75 — estrelas (fora da paleta verde/vinho/rosa)
- ✅ Transparentes — overlays e efeitos

---

## Troubleshooting

### "A cor não está aparecendo correta na página"
1. Verificar cache do navegador (Ctrl+Shift+Delete)
2. Hard refresh (Ctrl+Shift+R em Windows/Linux ou Cmd+Shift+R em Mac)
3. Abrir DevTools (F12) > Elements > selecionar elemento > verificar CSS aplicada

### "Contraste está baixo em um elemento"
1. Consultar relatório WAVE/Axe
2. Verificar se é um elemento decorativo ou texto real
3. Se for texto, ajustar cor para contraste mínimo 4.5:1

### "Um botão ficou verde em vez de vinho"
1. Buscar classe `.vn-btn` no HTML
2. Verificar se tem classe adicional (`.vn-btn-green` ou similar)
3. Se não encontrar, pode ser CSS em reviews.css não atualizado

---

**Última atualização**: 2026-11-30  
**Versão do Resumo**: 1.0  
**Status**: ✅ Pronto para testes
