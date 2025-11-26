// As variáveis globais __app_id e __firebase_config são automaticamente fornecidas pelo Canvas.
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {
    // Configurações de fallback
    apiKey: "AIzaSyA62Jy0JOPvLl-0ayqu8YIAE3TU6_3BjvM",
    authDomain: "hoteis-9948b.firebaseapp.com",
    databaseURL: "https://hoteis-9948b-default-rtdb.firebaseio.com",
    projectId: "hoteis-9948b",
    storageBucket: "hoteis-9948b.firebasestorage.app",
    messagingSenderId: "438057965850",
    appId: "1:438057965850:web:bf03e22b831bfa7d2bf4a3",
    measurementId: "G-M1G7KPJTFM"
};

// Inicializa o Firebase
const app = firebase.initializeApp(firebaseConfig);
const auth = app.auth();
const db = app.database();

const App = {
    data() {
        return {
            // Controle de Interface
            isSidebarOpen: false,
            currentSection: 'Dashboard',
            currentData: 'Hospedes', 
            dataView: true, // true = Tabela, false = Formulário

            // Autenticação
            isLoggedIn: false,
            user: null, // Usuário autenticado (deve ser o Admin)
            loginEmail: '',
            loginPassword: '',
            authError: '',
            isLoggingIn: false,
            
            // Variáveis de Cadastro
            isRegisteringAdmin: false, // Tela de registro de Admin
            registerEmail: '',         
            registerPassword: '',      
            isRegisteringCamareira: false, // Tela de registro de Camareira
            
            // Dados
            hospedes: [],
            camareiras: [],
            servicos: [], // ADICIONADO: Lista de Serviços
            
            // Filtros de Dados
            filterServicoTipo: 'Todos', // ADICIONADO: Filtro para Serviços
            
            // Modelos de Formulário
            newHospede: this.getEmptyHospede(),
            newCamareira: this.getEmptyCamareira(),
            newServico: this.getEmptyServico(), // ADICIONADO: Modelo de Serviço

            // UI e Feedback
            feedbackMessage: '',
            feedbackType: '', 
            showDeleteModal: false,
            itemToDelete: null,
            itemTypeToDelete: '',
            
            // Controle de Senhas (Olhinho)
            showHospedePassword: false,
            showCamareiraPassword: false,
            
            // Constante do WhatsApp para envio
            WHATSAPP_NUMBER: '5581995038049', 
        };
    },
    
    computed: {
        numHospedes() { return this.hospedes.length; },
        numQuartos() { return 20; },
        numServicos() { return this.servicos.length; }, // ADICIONADO: Contador de Serviços
        ocupacaoPercentual() {
            if (this.numQuartos === 0) return 0;
            return (this.numHospedes / this.numQuartos) * 100;
        },
        camareirasPorTurno() {
            return this.camareiras.reduce((acc, c) => {
                acc[c.turno] = (acc[c.turno] || 0) + 1;
                return acc;
            }, { 'Manhã': 0, 'Tarde': 0, 'Noite': 0 });
        },
        latestHospedes() {
            return [...this.hospedes]
                .sort((a, b) => new Date(b.checkin) - new Date(a.checkin))
                .slice(0, 4);
        },
        
        // ADICIONADO: Lógica de Filtragem de Serviços
        filteredServicos() {
            if (this.filterServicoTipo === 'Todos') {
                return this.servicos;
            }
            return this.servicos.filter(s => s.tipo === this.filterServicoTipo);
        }
    },

    methods: {
        // --- Utils e Máscaras ---
        applyMask(type, modelName) {
            let value = this[modelName][type === 'cpf' ? 'cpf' : 'whatsapp'];
            if (!value) return;

            value = value.replace(/\D/g, '');

            if (type === 'cpf') {
                value = value.replace(/(\d{3})(\d)/, '$1.$2');
                value = value.replace(/(\d{3})(\d)/, '$1.$2');
                value = value.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
            } else if (type === 'phone') {
                value = value.replace(/^(\d{2})(\d)/g, '($1) $2');
                value = value.replace(/(\d)(\d{4})$/, '$1-$2');
            }

            this[modelName][type === 'cpf' ? 'cpf' : 'whatsapp'] = value;
        },

        getEmptyHospede() {
            return {
                id: null,
                nome: '',
                cpf: '',
                quarto: null,
                checkin: new Date().toISOString().split('T')[0],
                email: '',
                whatsapp: '',
                senha: '', 
                endereco_predio: '',
                apartamento: '',
                unidade: '',
            };
        },
        getEmptyCamareira() {
            return {
                id: null,
                nome: '',
                turno: 'Manhã', 
                status: 'Ativa',
                email: '',
                whatsapp: '',
                senha: '',
            };
        },
        getEmptyServico() { // ATUALIZADO: Adicionado 'tipo'
            return { 
                id: null,
                tipo: 'Limpeza', // Novo campo para o filtro
                nome_servico: '',
                data: new Date().toISOString().split('T')[0],
                detalhes: '',
            };
        },
        
        formatDate(dateString) {
            if (!dateString) return '';
            const dateParts = dateString.split('-');
            if (dateParts.length === 3) {
                return `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
            }
            return dateString;
        },
        
        formatDateTime(isoString) {
            if (!isoString) return 'N/A';
            try {
                const date = new Date(isoString);
                const dateOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };
                const formattedDate = date.toLocaleDateString('pt-BR', dateOptions);
                const timeOptions = { hour: '2-digit', minute: '2-digit' };
                const formattedTime = date.toLocaleTimeString('pt-BR', timeOptions);
                return `${formattedDate} ${formattedTime}`;
            } catch (e) {
                console.error("Erro ao formatar data/hora:", e);
                return 'Data Inválida';
            }
        },

        showFeedback(message, type) {
            this.feedbackMessage = message;
            this.feedbackType = type;
            setTimeout(() => {
                this.feedbackMessage = '';
            }, 5000);
        },
        
        // --- Navegação e UI ---
        resetForm(type) {
            if (type === 'Hospedes') {
                this.newHospede = this.getEmptyHospede();
                this.showHospedePassword = false;
            } else if (type === 'Camareiras') {
                this.newCamareira = this.getEmptyCamareira();
                this.showCamareiraPassword = false;
            } else if (type === 'Servicos') { // ADICIONADO: Reset de Serviço
                this.newServico = this.getEmptyServico();
            }
        },

        editItem(type, item) {
            this.currentData = type;
            this.dataView = false; 
            
            if (type === 'Hospedes') {
                this.newHospede = { ...item };
                this.newHospede.senha = ''; 
                this.showHospedePassword = false; 
            } else if (type === 'Camareiras') {
                this.newCamareira = { ...item };
                this.newCamareira.senha = ''; 
                this.showCamareiraPassword = false;
            } else if (type === 'Servicos') { // ADICIONADO: Edição de Serviço
                this.newServico = { ...item };
            }
        },

        toggleSidebar() {
            this.isSidebarOpen = !this.isSidebarOpen;
        },
        closeSidebar() {
            if (window.innerWidth <= 992) {
                this.isSidebarOpen = false;
            }
        },
        togglePasswordVisibility(type) {
            if (type === 'Hospedes') {
                this.showHospedePassword = !this.showHospedePassword;
            } else if (type === 'Camareiras') {
                this.showCamareiraPassword = !this.showCamareiraPassword;
            }
        },

        // --- Autenticação ---
        handleAuthStateChange(user) {
            if (user) {
                this.isLoggedIn = true;
                this.user = user;
                this.isRegisteringAdmin = false; 
                this.isRegisteringCamareira = false; 
                this.listenForData(); 
            } else {
                this.isLoggedIn = false;
                this.user = null;
                this.hospedes = [];
                this.camareiras = [];
                this.servicos = []; // ADICIONADO: Limpa serviços ao deslogar
            }
        },

        async handleLogin() {
            this.authError = '';
            this.isLoggingIn = true;
            try {
                await auth.signInWithEmailAndPassword(this.loginEmail, this.loginPassword);
            } catch (error) {
                this.authError = 'Erro de login: Verifique e-mail e senha.';
                console.error("Login Error:", error);
            } finally {
                this.isLoggingIn = false;
            }
        },

        async handleRegisterAdmin() {
            this.authError = '';
            this.isLoggingIn = true;
            try {
                if (this.registerPassword.length < 6) {
                    this.authError = 'A senha deve ter no mínimo 6 caracteres.';
                    return;
                }
                
                const userCredential = await auth.createUserWithEmailAndPassword(this.registerEmail, this.registerPassword);
                const adminUid = userCredential.user.uid;

                const pendingRef = db.ref(`usuarios/Camareiras_Autocadastro`);
                const pendingSnapshot = await pendingRef.once('value');
                const pendingData = pendingSnapshot.val();

                if (pendingData) {
                    const camareirasRef = db.ref(`usuarios/${adminUid}/Camareiras`);
                    
                    const movePromises = Object.keys(pendingData).map(camareiraUid => {
                        const camareiraData = pendingData[camareiraUid];
                        
                        const dataToSave = {
                            ...camareiraData,
                            id_auth: camareiraUid, 
                            status: 'Pendente' 
                        };
                        
                        return camareirasRef.push(dataToSave);
                    });
                    
                    await Promise.all(movePromises);
                    
                    await pendingRef.remove(); 
                }
                
                this.registerEmail = '';
                this.registerPassword = '';
                this.showFeedback('Conta de Administrador criada com sucesso! Camareiras pré-cadastradas foram importadas.', 'success');
                
            } catch (error) {
                let errorMessage = 'Erro ao registrar. Tente novamente.';
                if (error.code === 'auth/email-already-in-use') {
                    errorMessage = 'Este e-mail já está em uso.';
                } else if (error.code === 'auth/invalid-email') {
                    errorMessage = 'Formato de e-mail inválido.';
                } else if (error.code === 'auth/weak-password') {
                    errorMessage = 'A senha é muito fraca (mínimo 6 caracteres).';
                }
                this.authError = errorMessage;
                console.error("Register Admin Error:", error);
            } finally {
                this.isLoggingIn = false;
            }
        },
        
        async handleRegisterCamareira() {
            this.authError = '';
            this.isLoggingIn = true;
            try {
                const item = this.newCamareira;
                if (!item.nome || !item.email || !item.senha || !item.turno) {
                    this.authError = 'Por favor, preencha todos os campos obrigatórios (Nome, E-mail, Senha, Turno).';
                    return;
                }
                if (item.senha.length < 6) {
                    this.authError = 'A senha deve ter no mínimo 6 caracteres.';
                    return;
                }
                
                const userCredential = await auth.createUserWithEmailAndPassword(item.email, item.senha);
                const camareiraUid = userCredential.user.uid;
                
                const refPath = `usuarios/Camareiras_Autocadastro/${camareiraUid}`;

                const dataComCadastro = {
                    nome: item.nome,
                    email: item.email,
                    whatsapp: item.whatsapp,
                    turno: item.turno, 
                    status: 'Pendente', 
                    data_cadastro: new Date().toISOString(), 
                };
                
                await db.ref(refPath).set(dataComCadastro); 

                this.showFeedback('Camareira cadastrada com sucesso! Você já pode tentar logar, mas um administrador deve revisar e liberar sua conta.', 'success');
                this.resetForm('Camareiras');
                this.isRegisteringCamareira = false;
                
            } catch (error) {
                let errorMessage = 'Erro ao registrar camareira. Tente novamente.';
                if (error.code === 'auth/email-already-in-use') {
                    errorMessage = 'Este e-mail já está em uso.';
                } else if (error.code === 'auth/invalid-email') {
                    errorMessage = 'Formato de e-mail inválido.';
                } else if (error.code === 'auth/weak-password') {
                    errorMessage = 'A senha é muito fraca (mínimo 6 caracteres).';
                }
                this.authError = errorMessage;
                console.error("Register Camareira Error:", error);
            } finally {
                this.isLoggingIn = false;
            }
        },

        async logout() {
            try {
                await auth.signOut();
                this.showFeedback('Você saiu do sistema.', 'success');
                this.currentSection = 'Dashboard';
                this.isSidebarOpen = false;
            } catch (error) {
                this.showFeedback('Erro ao sair.', 'error');
            }
        },

        // --- Banco de Dados (Firebase) ---
        listenForData() {
            if (!this.user) return; 
            const uid = this.user.uid;

            // Escuta dados de Hóspedes
            db.ref(`usuarios/${uid}/Hospedes`).on('value', (snapshot) => {
                const data = snapshot.val();
                this.hospedes = data ? Object.keys(data).map(key => ({ id: key, ...data[key] })) : [];
            });

            // Escuta dados de Camareiras
            db.ref(`usuarios/${uid}/Camareiras`).on('value', (snapshot) => {
                const data = snapshot.val();
                this.camareiras = data ? Object.keys(data).map(key => ({ id: key, ...data[key] })) : [];
            });
            
            // ADICIONADO: Escuta dados de Serviços
            db.ref(`usuarios/${uid}/Servicos`).on('value', (snapshot) => {
                const data = snapshot.val();
                this.servicos = data ? Object.keys(data).map(key => ({ 
                    id: key, 
                    ...data[key],
                })) : [];
            });
        },

        // --- Notificação WhatsApp ---
        sendWhatsAppNotification(serviceData) {
            
            // ADICIONADO: Tipo do Serviço na mensagem
            const message = `*🚨 NOVA SOLICITAÇÃO DE SERVIÇO 🚨*\n\n` +
                            `*Tipo:* ${serviceData.tipo}\n` +
                            `*Total de Hospedes:* ${serviceData.nome_servico}\n` +
                            `*Data Desejada:* ${this.formatDate(serviceData.data)}\n` +
                            `*Detalhes:* ${serviceData.detalhes || 'Nenhum detalhe adicional.'}\n\n` +
                            `*Solicitação enviada às:* ${this.formatDateTime(serviceData.data_solicitacao)}`;

            const whatsappUrl = `https://wa.me/${this.WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
            
            // Abre uma nova janela/aba com a mensagem
            window.open(whatsappUrl, '_blank');
        },

        async submitForm(type) {
            if (!this.user) {
                this.showFeedback('Erro: Usuário não autenticado.', 'error');
                return;
            }

            const isHospede = type === 'Hospedes';
            const isCamareira = type === 'Camareiras';
            const isServico = type === 'Servicos'; 
            
            let item, collectionName, itemName;

            if (isHospede) {
                item = this.newHospede;
                collectionName = 'Hospedes';
                itemName = 'Hóspede';
            } else if (isCamareira) {
                item = this.newCamareira;
                collectionName = 'Camareiras';
                itemName = 'Camareira';
            } else if (isServico) {
                item = this.newServico;
                collectionName = 'Servicos';
                itemName = 'Serviço';
            } else {
                return; 
            }

            const refPath = `usuarios/${this.user.uid}/${collectionName}`;

            try {
                
                // Validação Específica para Serviço
                if (isServico) {
                    // ADICIONADO: Validação do campo 'tipo'
                    if (!item.nome_servico || !item.data || !item.tipo) { 
                        this.showFeedback('Por favor, preencha o Tipo, Nome do Serviço e a Data.', 'error');
                        return;
                    }
                }
                // Validação Geral (Nome/Email para Hospede/Camareira)
                if ((isHospede || isCamareira) && (!item.nome || !item.email)) {
                    this.showFeedback('Por favor, preencha nome e e-mail.', 'error');
                    return;
                }

                const dataToSave = { ...item };
                if (isHospede || isCamareira) {
                    delete dataToSave.senha;
                }

                if (item.id) {
                    // --- EDIÇÃO ---
                    if (isHospede || isCamareira) {
                        if (item.senha && item.senha.length > 0 && item.senha.length < 6) {
                            this.showFeedback('A senha deve ter no mínimo 6 caracteres.', 'error');
                            return;
                        }
                    }
                    
                    await db.ref(`${refPath}/${item.id}`).update(dataToSave);
                    this.showFeedback(`${itemName} atualizado(a) com sucesso!`, 'success');
                } else {
                    // --- CRIAÇÃO ---
                    if ((isHospede || isCamareira) && (!item.senha || item.senha.length < 6)) {
                        this.showFeedback('A senha deve ter no mínimo 6 caracteres.', 'error');
                        return;
                    }
                    
                    if (isServico) {
                        dataToSave.data_solicitacao = new Date().toISOString(); 
                    } else {
                        dataToSave.data_cadastro = new Date().toISOString(); 
                    }

                    await db.ref(refPath).push(dataToSave);
                    this.showFeedback(`${itemName} cadastrado(a) com sucesso!`, 'success');
                    
                    // AÇÃO CRUCIAL: Enviar notificação WhatsApp após o cadastro
                    if (isServico) {
                        this.sendWhatsAppNotification(dataToSave);
                        this.showFeedback('Serviço cadastrado e notificação WhatsApp enviada!', 'success');
                    }
                }

                this.resetForm(type);
                this.dataView = true; 
            } catch (error) {
                this.showFeedback('Erro ao salvar: ' + error.message, 'error');
            }
        },

        deleteItem(type, item) {
            this.itemToDelete = item;
            this.itemTypeToDelete = type === 'Hospedes' ? 'Hóspede' : type === 'Camareiras' ? 'Camareira' : 'Serviço'; // ATUALIZADO
            this.showDeleteModal = true;
        },

        closeModal() {
            this.showDeleteModal = false;
            this.itemToDelete = null;
        },

        async confirmDeletion() {
            if (!this.user) return;

            const item = this.itemToDelete;
            const collectionName = this.itemTypeToDelete === 'Hóspede' ? 'Hospedes' : this.itemTypeToDelete === 'Camareira' ? 'Camareiras' : 'Servicos'; // ATUALIZADO
            const refPath = `usuarios/${this.user.uid}/${collectionName}`;
            
            if (!item || !item.id) return this.closeModal();

            try {
                await db.ref(`${refPath}/${item.id}`).remove();
                this.showFeedback('Item excluído com sucesso.', 'success');
            } catch (error) {
                this.showFeedback('Erro ao excluir: ' + error.message, 'error');
            }
            this.closeModal();
        },
    },

    mounted() {
        auth.onAuthStateChanged(this.handleAuthStateChange);
    },
};

Vue.createApp(App).mount('#app');