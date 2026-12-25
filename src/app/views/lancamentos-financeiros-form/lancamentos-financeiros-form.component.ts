import { formatDate } from '@angular/common';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { BehaviorSubject, Observable } from 'rxjs';
import { TipoMensagem } from 'src/app/core/enums/tipo-mensagem-enums';
import { handleApiError } from 'src/app/core/utils/error-handler.util';
import { CategoriaDespesasResponse } from 'src/app/core/interfaces/categoria-despesa-response.interface';
import { ConfiguracaoLancamentos } from 'src/app/core/interfaces/configuracao-lancamentos.interface';
import { DespesaMensal } from 'src/app/core/interfaces/despesa-mensal.interface';
import { DespesasFixasMensais } from 'src/app/core/interfaces/despesas-fixas-mensais.interface';
import { HistoricoSubtotalDespesa } from 'src/app/core/interfaces/historico-subtotal-despesa.interface';
import { LancamentosFinanceiros } from 'src/app/core/interfaces/lancamentos-financeiros.interface';
import { LancamentosMensais } from 'src/app/core/interfaces/lancamentos-mensais.interface';
import { DetalheDespesasService } from 'src/app/core/services/detalhe-despesas.service';
import { LancamentosFinanceirosService } from 'src/app/core/services/lancamentos-financeiros.service';
import { LembretesService } from 'src/app/core/services/lembretes.service';
import { LoginService } from 'src/app/core/services/login.service';
import { MensagemService } from 'src/app/core/services/mensagem.service';
import { SessaoService } from 'src/app/core/services/sessao.service';
import {
  ApexAxisChartSeries,
  ApexChart,
  ChartComponent,
  ApexDataLabels,
  ApexPlotOptions,
  ApexYAxis,
  ApexLegend,
  ApexStroke,
  ApexXAxis,
  ApexFill,
  ApexTooltip
} from "ng-apexcharts";
import { RelatorioDespesasReceitas } from 'src/app/core/interfaces/relatorio-despesas-receitas.interface';

export type ChartOptions = {
  series: ApexAxisChartSeries;
  chart: ApexChart;
  dataLabels: ApexDataLabels;
  plotOptions: ApexPlotOptions;
  yaxis: ApexYAxis;
  xaxis: ApexXAxis;
  fill: ApexFill;
  tooltip: ApexTooltip;
  stroke: ApexStroke;
  legend: ApexLegend;
};

interface HistoricoDespesaMes {
  label: string;
  valor: number;
  altura: number;
  x: number;
  y: number;
  referencia: boolean;
}

interface HistoricoDespesaGrafico {
  meses: HistoricoDespesaMes[];
  largura: number;
  caminho: string;
  area: string;
}

@Component({
  selector: 'app-lancamentos-financeiros-form',
  templateUrl: './lancamentos-financeiros-form.component.html',
  styleUrls: ['./lancamentos-financeiros-form.component.css']
})
export class LancamentosFinanceirosFormComponent implements OnInit, OnDestroy {
  public carregando: boolean = false;
  public isMobile = window.innerWidth < 768;
  public isMobileLandscape = window.innerWidth <= 1000 && window.innerHeight <= 500;
  public acoesCabecalhoExpandidas = false;
  public receitasMobileExpandidas = false;
  public acoesModalConsolidacaoExpandidas = false;
  public mostrarBarraAcoesDespesas = false;
  private linhaFinalDespesasVisivel = false;
  private observadorTabelaDespesas: IntersectionObserver;
  private lancamentosFinanceiros$: Observable<LancamentosFinanceiros[]>;
  private lancamentosMensais: LancamentosMensais[];
  private lancamentosMensaisConsolidados: LancamentosMensais[];
  private relatorioLancamentos: RelatorioDespesasReceitas;
  private categoriaDespesa: CategoriaDespesasResponse;
  private _despesasCheckbox = new BehaviorSubject<LancamentosMensais[]>([]);
  public historicoDespesaAtiva: string;
  private historicoDespesas: { [chave: string]: HistoricoDespesaGrafico } = {};
  private historicoDespesasCarregando: { [chave: string]: boolean } = {};
  private historicoDespesasComErro: { [chave: string]: boolean } = {};

  private pesquisaForm: FormGroup;
  private checkDespesasForm: FormGroup;
  private modalCriarEditarReceitaForm: FormGroup;
  private modalParametrizacaoForm: FormGroup;
  private modalAutenticacaoForm: FormGroup;
  private modalConsolidacaoDespesasMensaisForm: FormGroup;
  private modalRef: BsModalRef;
  private modalRefConsolidacaoDespesasMensais: BsModalRef;
  private modalRefExibirDespesasConsolidadas: BsModalRef;

  private despesaRef: number;
  private despesaRefCategoria: number;
  private receitaSelecionada: DespesasFixasMensais;
  private parametrizacoes: ConfiguracaoLancamentos;
  private quantidadeTentativasAutenticacao: number;

  private valorReceitaControl = new FormControl();
  private eventModalConfirmacao: String = "";
  private mensagemModalConfirmacao: String = "";
  private checkboxesMarcadas: Boolean = false;
  private exibirValores: Boolean = true;
  private chartOptions: any;

  @ViewChild('modalConfirmacaoExcluirDespesa', { static: false }) modalConfirmacaoExcluirDespesa;
  @ViewChild('modalConfirmacaoEventos', { static: false }) modalConfirmacaoEventos;
  @ViewChild('modalCategoriaDetalheDespesa', { static: false }) modalCategoriaDetalheDespesa;
  @ViewChild('modalAutenticacaoUsuario', { static: false }) modalAutenticacaoUsuario;
  @ViewChild('modalConsolidacaoDespesasMensais', { static: false }) modalConsolidacaoDespesasMensais;
  @ViewChild('modalExibirDespesasConsolidadas', { static: false }) modalExibirDespesasConsolidadas;
  @ViewChild('finalTabelaDespesasMobile', { static: false }) private finalTabelaDespesasMobile: ElementRef;
  @ViewChild("chart", { static: false }) chart: ChartComponent;

  constructor(
    private formBuilder: FormBuilder,
    private sessaoService: SessaoService,
    private lancamentosService: LancamentosFinanceirosService,
    private detalheService: DetalheDespesasService,
    private loginService: LoginService,
    private router: Router,
    private modalService: BsModalService,
    private mensagens: MensagemService,
    private lembreteService: LembretesService
  ) { }

  ngOnInit() {
    this.carregando = true;
    this.carregarConfiguracaoLancamentos();

    this.modalCriarEditarReceitaForm = this.formBuilder.group({
      nomeReceita: ['', Validators.required],
      tipoReceita: ['', Validators.required],
      checkDespesaObrigatoria: ['']
    });

    this.pesquisaForm = this.formBuilder.group({
      cbMes: [this.getMesAtual(), Validators.required],
      cbAno: [this.getAnoAtual(), Validators.required]
    });

    this.modalAutenticacaoForm = this.formBuilder.group({
      usuario: [],
      senha: []
    });

    this.modalConsolidacaoDespesasMensaisForm = this.formBuilder.group({
      nomeConsolidacao: []
    });

    this.quantidadeTentativasAutenticacao = 2; // 3 tentativas para bloqueio

    this.lancamentosService.recebeMensagem().subscribe(tipo => {
      if (tipo == "recarregarDetalhes") {
        this.carregarDespesas();
      }
    }, () => {
      this.mensagens.enviarMensagem("Ocorreu um erro ao carregar as informações da despesa, tente novamente mais tarde.", TipoMensagem.Erro);
    });
  }

  @HostListener('window:resize')
  onWindowResize() {
    const isMobile = window.innerWidth < 768;
    const isMobileLandscape = window.innerWidth <= 1000 && window.innerHeight <= 500;
    if (isMobile && !this.isMobile) {
      this.acoesCabecalhoExpandidas = false;
      this.receitasMobileExpandidas = false;
      this.acoesModalConsolidacaoExpandidas = false;
    }
    if (isMobileLandscape !== this.isMobileLandscape) {
      this.acoesModalConsolidacaoExpandidas = false;
    }
    if (!isMobile) {
      this.mostrarBarraAcoesDespesas = false;
    }
    this.isMobile = isMobile;
    this.isMobileLandscape = isMobileLandscape;
    this.atualizarVisibilidadeBarraAcoesDespesas();
  }

  alternarAcoesCabecalho() {
    this.acoesCabecalhoExpandidas = !this.acoesCabecalhoExpandidas;
  }

  alternarReceitasMobile() {
    this.receitasMobileExpandidas = !this.receitasMobileExpandidas;
  }

  alternarAcoesModalConsolidacao() {
    this.acoesModalConsolidacaoExpandidas = !this.acoesModalConsolidacaoExpandidas;
  }

  ngAfterViewInit() {
    if (typeof IntersectionObserver !== 'undefined' && this.finalTabelaDespesasMobile) {
      this.observadorTabelaDespesas = new IntersectionObserver(entries => {
        this.linhaFinalDespesasVisivel = entries.some(entry => entry.isIntersecting);
        this.atualizarVisibilidadeBarraAcoesDespesas();
      });
      this.observadorTabelaDespesas.observe(this.finalTabelaDespesasMobile.nativeElement);
    }

    setTimeout(() => {
      this.lembreteService.enviaMensagem("loadHome");
    }, 500);
  }

  ngOnDestroy() {
    if (this.observadorTabelaDespesas) {
      this.observadorTabelaDespesas.disconnect();
    }
  }

  private atualizarVisibilidadeBarraAcoesDespesas() {
    this.mostrarBarraAcoesDespesas = this.isMobile &&
      (this.getDespesasChecked().length > 0 || this.linhaFinalDespesasVisivel);
  }

  carregarDespesas() {
    this.carregando = true;
    this.receitaSelecionada = null;
    this.resetDespesasCheckbox();
    if (this.modalRefExibirDespesasConsolidadas) {
      this.fecharModalExibirDespesasConsolidadas();
    }

    this.carregarLancamentosFinanceiros();
    this.sessaoService.validarSessao();
  }

  carregarLancamentosFinanceiros() {
    let mes = this.pesquisaForm.get('cbMes').value;
    let ano = this.pesquisaForm.get('cbAno').value;

    this.lancamentosService.getLancamentosFinanceiros(mes, ano).subscribe((res: any) => {
      this.lancamentosFinanceiros$ = res;
      this.lancamentosMensais = res.lancamentosMensais;
      this.lancamentosMensaisConsolidados = null;
      this.relatorioLancamentos = res.relatorioDespesasReceitas;
      this.despesaRef = res.idDespesa;
      this.carregarCategoriaDespesas(this.despesaRef);
      this.carregarGrafico();
      this.carregando = false;
    }, (error) => {
      this.carregando = false;
      handleApiError(error, this.mensagens, 'Ocorreu um erro ao carregar as informações da despesa, tente novamente mais tarde.');
    });
  }

  carregarGrafico() {
    if (!this.relatorioLancamentos ||
      !Array.isArray(this.relatorioLancamentos.receitas) ||
      !Array.isArray(this.relatorioLancamentos.despesas) ||
      !Array.isArray(this.relatorioLancamentos.meses) ||
      this.relatorioLancamentos.meses.length === 0) {
      this.chartOptions = null;
      return;
    }

    let receitas = this.relatorioLancamentos.receitas;
    let despesas = this.relatorioLancamentos.despesas;
    let mesReferencia = this.relatorioLancamentos.meses;

    const mesesGrafico: string[] = [];
    const coresMesesGrafico: string[] = [];
    for (let index = 0; index < mesReferencia.length; index++) {
      const despesaIgualOuMaiorQueReceita = despesas[index] >= receitas[index];
      mesesGrafico.push(despesaIgualOuMaiorQueReceita ? `⚠ ${mesReferencia[index]}` : mesReferencia[index]);
      coresMesesGrafico.push(despesaIgualOuMaiorQueReceita ? "#B42318" : "#344054");
    }

    this.chartOptions = {
      chart: {
        type: "bar",
        height: Math.max(330, mesReferencia.length * 48 + 80),
        fontFamily: "Inter, 'Segoe UI', sans-serif",
        foreColor: "#475467",
        background: "transparent",
        toolbar: {
          show: false
        },
        animations: {
          enabled: true,
          easing: "easeinout",
          speed: 450
        }
      },
      colors: ["#3985F7", "#E5484D"],
      series: [
        {
          name: "Receita",
          data: receitas
        },
        {
          name: "Despesa",
          data: despesas
        }
      ],
      plotOptions: {
        bar: {
          horizontal: true,
          barHeight: "82%",
          startingShape: "rounded",
          endingShape: "rounded",
          dataLabels: {
            position: "center",
            hideOverflowingLabels: true
          }
        }
      },
      dataLabels: {
        enabled: true,
        formatter: function (val) {
          return "R$ " + val.toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          });
        },
        style: {
          fontSize: "11px",
          fontWeight: 600,
          colors: ["#ffffff"]
        },
        background: {
          enabled: false
        }
      },
      stroke: {
        show: true,
        width: 1,
        colors: ["#ffffff"]
      },
      xaxis: {
        categories: mesesGrafico,
        labels: {
          style: {
            colors: "#667085",
            fontSize: "11px"
          }
        },
        axisBorder: {
          show: false
        },
        axisTicks: {
          show: false
        }
      },
      yaxis: {
        labels: {
          style: {
            colors: coresMesesGrafico,
            fontSize: "12px",
            fontWeight: 500
          }
        }
      },
      grid: {
        borderColor: "#E4E7EC",
        strokeDashArray: 4,
        xaxis: {
          lines: {
            show: true
          }
        },
        yaxis: {
          lines: {
            show: false
          }
        },
        row: {
          colors: ["#F8FAFC", "transparent"],
          opacity: 0.6
        },
        padding: {
          top: -12,
          left: 8,
          right: 16
        }
      },
      fill: {
        opacity: 1
      },
      legend: {
        position: "bottom",
        horizontalAlign: "center",
        fontSize: "12px",
        fontFamily: "Inter, 'Segoe UI', sans-serif",
        fontWeight: 500,
        labels: {
          colors: "#475467"
        },
        markers: {
          width: 10,
          height: 10,
          radius: 5,
          fillColors: ["#3985F7", "#E5484D"]
        },
        itemMargin: {
          horizontal: 14,
          vertical: 4
        }
      },
      tooltip: {
        theme: "light",
        shared: true,
        intersect: false,
        style: {
          fontSize: "12px",
          fontFamily: "Inter, 'Segoe UI', sans-serif"
        },
        y: {
          formatter: function (val) {
            return "R$ " + val.toLocaleString("pt-BR", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            });
          }
        }
      }
    };

  }

  ocultarExibirValores(): void {
    this.exibirValores = !this.exibirValores;
  }

  removerPorcentagem(valor: string): string {
    return valor.replace('%', '');
  }

  obterChaveHistoricoDespesa(despesa: LancamentosMensais): string {
    return `${despesa.idDetalheDespesa}-${this.pesquisaForm.get('cbMes').value}-${this.pesquisaForm.get('cbAno').value}`;
  }

  mostrarHistoricoDespesa(despesa: LancamentosMensais, permitirDespesaConsolidada: boolean = false): void {
    if (despesa.tpLinhaSeparacao !== 'N' ||
      (!permitirDespesaConsolidada && despesa.tpDespesaConsolidacao !== 'N')) {
      return;
    }

    const chave = this.obterChaveHistoricoDespesa(despesa);
    this.historicoDespesaAtiva = chave;

    if (this.historicoDespesas[chave]) {
      this.centralizarMesReferenciaHistorico();
      return;
    }

    if (this.historicoDespesasCarregando[chave]) {
      return;
    }

    this.historicoDespesasCarregando[chave] = true;
    const mesReferencia = Number(this.pesquisaForm.get('cbMes').value);
    const anoReferencia = Number(this.pesquisaForm.get('cbAno').value);
    this.lancamentosService.getHistoricoSubtotalDespesa(
      despesa.idDespesa,
      despesa.idDetalheDespesa,
      mesReferencia,
      anoReferencia
    ).subscribe((res: HistoricoSubtotalDespesa[]) => {
      if (!Array.isArray(res)) {
        delete this.historicoDespesasCarregando[chave];
        this.historicoDespesasComErro[chave] = true;
        this.mensagens.enviarMensagem('A resposta do histórico da despesa é inválida.', TipoMensagem.Erro);
        return;
      }

      const historicoRecebido = res.slice();
      const possuiMesReferencia = historicoRecebido.some(mes =>
        Number(mes.mes) === mesReferencia && Number(mes.ano) === anoReferencia
      );

      if (!possuiMesReferencia) {
        historicoRecebido.push({
          mes: mesReferencia,
          ano: anoReferencia,
          valorTotalDespesa: despesa.svlTotalGastoMes || 0
        });
      }

      historicoRecebido.sort((a, b) =>
        (Number(a.ano) * 12 + Number(a.mes)) - (Number(b.ano) * 12 + Number(b.mes))
      );

      const historico: HistoricoDespesaMes[] = [];
      for (let index = 0; index < historicoRecebido.length; index++) {
        const mes = historicoRecebido[index];
        historico.push({
          label: this.formatarMesHistorico(mes.mes, mes.ano),
          valor: this.converterValorHistorico(mes.valorTotalDespesa),
          altura: 0,
          x: 0,
          y: 0,
          referencia: Number(mes.mes) === mesReferencia && Number(mes.ano) === anoReferencia
        });
      }

      const maiorValor = historico.reduce((maior, mes) => Math.max(maior, mes.valor), 0);
      const meses = historico.map((mes, index) => ({
        ...mes,
        altura: maiorValor === 0 ? 0 : (mes.valor / maiorValor) * 100,
        x: (index * 96) + 44,
        y: 104 - ((maiorValor === 0 ? 0 : mes.valor / maiorValor) * 52),
        referencia: mes.referencia
      }));
      const caminho = this.gerarCurvaHistorico(meses);

      this.historicoDespesas[chave] = {
        meses,
        largura: meses.length * 96,
        caminho,
        area: `${caminho} L ${meses[meses.length - 1].x} 126 L ${meses[0].x} 126 Z`
      };
      delete this.historicoDespesasCarregando[chave];
      delete this.historicoDespesasComErro[chave];
      this.centralizarMesReferenciaHistorico();
    }, error => {
      delete this.historicoDespesasCarregando[chave];
      this.historicoDespesasComErro[chave] = true;
      handleApiError(error, this.mensagens, 'Ocorreu um erro ao carregar o histórico desta despesa.');
    });
  }

  ocultarHistoricoDespesa(despesa: LancamentosMensais): void {
    const chave = this.obterChaveHistoricoDespesa(despesa);
    if (this.historicoDespesaAtiva === chave) {
      this.historicoDespesaAtiva = null;
    }
  }

  formatarValorHistorico(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private centralizarMesReferenciaHistorico(): void {
    setTimeout(() => {
      const viewports = document.getElementsByClassName('historico-despesa-grafico');
      for (let index = 0; index < viewports.length; index++) {
        const viewport = viewports[index] as HTMLElement;
        if (viewport.getAttribute('data-historico-despesa') !== this.historicoDespesaAtiva) {
          continue;
        }

        const mesReferencia = viewport.querySelector('.historico-despesa-mes-referencia') as HTMLElement;

        if (!mesReferencia || viewport.clientWidth === 0) {
          continue;
        }

        const posicaoCentralizada = mesReferencia.offsetLeft -
          ((viewport.clientWidth - mesReferencia.offsetWidth) / 2);
        viewport.scrollLeft = Math.max(
          0,
          Math.min(posicaoCentralizada, viewport.scrollWidth - viewport.clientWidth)
        );
      }
    }, 0);
  }

  private formatarMesHistorico(mes: number, ano: number): string {
    const data = new Date(ano, mes - 1, 1);
    return `${data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${ano.toString().slice(-2)}`;
  }

  private gerarCurvaHistorico(meses: HistoricoDespesaMes[]): string {
    let caminho = `M ${meses[0].x} ${meses[0].y}`;

    for (let index = 1; index < meses.length; index++) {
      const anterior = meses[index - 1];
      const atual = meses[index];
      const meioX = (anterior.x + atual.x) / 2;
      caminho += ` C ${meioX} ${anterior.y}, ${meioX} ${atual.y}, ${atual.x} ${atual.y}`;
    }

    return caminho;
  }

  private converterValorHistorico(valor: string | number): number {
    if (typeof valor === 'number') {
      return isFinite(valor) ? valor : 0;
    }

    if (!valor) {
      return 0;
    }

    const valorLimpo = valor.toString().replace(/[^\d,.-]/g, '');
    const normalizado = valorLimpo.indexOf(',') >= 0
      ? valorLimpo.replace(/\./g, '').replace(',', '.')
      : valorLimpo;
    const resultado = Number(normalizado);

    return isFinite(resultado) ? resultado : 0;
  }

  carregarDespesasConsolidadas(idDespesa: string, idDespesaConsolidacao: string) {
    this.modalRefExibirDespesasConsolidadas = undefined;
    this.acoesModalConsolidacaoExpandidas = false;

    this.lancamentosService.getLancamentosMensaisConsolidados(idDespesa, idDespesaConsolidacao).subscribe((res: any) => {
      this.lancamentosMensaisConsolidados = res;
      this.modalRefExibirDespesasConsolidadas = this.modalService.show(this.modalExibirDespesasConsolidadas);
    });
  }

  carregarCategoriaDespesas(idDespesa: number) {
    if (this.despesaRefCategoria == null) {
      this.despesaRefCategoria = idDespesa;
    }

    if (idDespesa != null && idDespesa > -1) {
      this.lancamentosService.getSubTotalCategoriaDespesas(idDespesa).subscribe((res: any) => {
        res.mesAnoReferencia = "Mês Referência: ".concat(res.mesAnoReferencia);
        this.categoriaDespesa = res;
      },
        error => {
          handleApiError(error, this.mensagens, 'Ocorreu um erro ao carregar o subtotal de categorias de despesas.');
        });
    } else {
      //Caso retorne -1, indica que é para buscar os lançamentos totais do ano (23/12/2025)
      let anoRef = this.pesquisaForm.get('cbAno').value;

      this.lancamentosService.getSubTotalAnoCategoriaDespesas(anoRef).subscribe((res: any) => {
        res.mesAnoReferencia = "ANO - ".concat(anoRef);
        this.categoriaDespesa = res;
      },
        error => {
          handleApiError(error, this.mensagens, 'Ocorreu um erro ao carregar o subtotal do ano de categorias de despesas.');
        });
    }
  }

  visualizarCategoriasMesAnterior() {
    this.desmarcarCheckBox();
    this.carregarCategoriaDespesas(--this.despesaRefCategoria);
  }

  visualizarCategoriasMesSeguinte() {
    this.desmarcarCheckBox();
    this.carregarCategoriaDespesas(++this.despesaRefCategoria);
  }

  onExibirSubTotalAno(checked: any) {
    this.carregarCategoriaDespesas(checked ? -1 : this.despesaRefCategoria);
  }

  desmarcarCheckBox() {
    const checkbox = document.getElementById("checkExibirTotalAnual") as HTMLInputElement;
    if (checkbox) {
      checkbox.checked = false; // desmarca o checkbox
    }
  }

  carregarConfiguracaoLancamentos() {
    this.inicializarVariaveis();

    this.lancamentosService.getConfiguracaoLancamentos().subscribe((res: ConfiguracaoLancamentos) => {
      this.parametrizacoes = res;
      let mesReferencia = (res.mesReferencia <= 9 ? "0".concat(res.mesReferencia.toString()) : res.mesReferencia);
      let anoReferencia = (null == res.anoReferencia ? this.getAnoAtual() : res.anoReferencia.toString());

      this.pesquisaForm = this.formBuilder.group({
        cbMes: [mesReferencia, Validators.required],
        cbAno: [anoReferencia, Validators.required]
      });

      this.checkDespesasForm = this.formBuilder.group({
        checkMarcarTodasDespesas: [false]
      });

      this.modalParametrizacaoForm = this.formBuilder.group({
        dataVirada: [res.dataViradaMes, Validators.required],
        checkViradaAutomatica: [res.bviradaAutomatica, Validators.required]
      });

      this.lancamentosFinanceiros$ = null;
      this.lancamentosMensais = null;
      this.carregarLancamentosFinanceiros();
    },
      error => {
        this.carregando = false;
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao carregar os lançamentos financeiros.');
      });
  }

  inicializarVariaveis() {
    this.parametrizacoes = {
      dataViradaMes: null,
      mesReferencia: null,
      idFuncionario: null,
      bviradaAutomatica: null,
      qtdeLembretes: null,
      anosReferenciaFiltro: []
    };

    this.categoriaDespesa = {
      categorias: null,
      mesAnoReferencia: ""
    };
  }

  /* -------------- Receitas Fixas Mensais -------------- */
  subirLinhaReceita(receita: DespesasFixasMensais) {
    let iOrdemAtual = receita.idOrdem;
    let iNovaOrdem = (receita.idOrdem - 1);

    this.atualizarOrdemLinhaReceitaService(receita.idDespesa, iOrdemAtual, iNovaOrdem);
  }

  descerLinhaReceita(receita: DespesasFixasMensais) {
    let iOrdemAtual = receita.idOrdem;
    let iNovaOrdem = (receita.idOrdem + 1);

    this.atualizarOrdemLinhaReceitaService(receita.idDespesa, iOrdemAtual, iNovaOrdem);
  }

  setReceitaSelecionada(receita: DespesasFixasMensais) {
    this.receitaSelecionada = receita;
  }

  editarReceitaSelecionada(receita: DespesasFixasMensais) {
    this.setReceitaSelecionada(receita);

    this.valorReceitaControl.setValue(receita.dvlTotal);

    this.modalCriarEditarReceitaForm.setValue({
      nomeReceita: receita.dsDescricao,
      tipoReceita: receita.tpStatus,
      checkDespesaObrigatoria: (receita.tpFixasObrigatorias == "S" ? true : false)
    });

    setarFocoCampo('nomeReceita');
  }

  resetModalCriarEditarReceita() {
    this.receitaSelecionada = null;
    this.valorReceitaControl.setValue("0.00");
    this.modalCriarEditarReceitaForm.setValue({
      nomeReceita: '',
      tipoReceita: '+',
      checkDespesaObrigatoria: true
    });

    setarFocoCampo('nomeReceita');
  }


  gravarReceita() {
    if (this.modalCriarEditarReceitaForm.get('tipoReceita').value == "< X >") {
      this.valorReceitaControl.setValue("0.00");
    } else if (null == this.valorReceitaControl.value) {
      this.mensagens.enviarMensagem("O Valor da receita não pode estar em branco ou vazio.", TipoMensagem.Generica);
      return;
    }

    let checkDespesaObrigatoria = this.modalCriarEditarReceitaForm.get('checkDespesaObrigatoria').value;
    let ordem = (null != this.receitaSelecionada ? this.receitaSelecionada.idOrdem : null);

    let request: DespesasFixasMensais = {
      idDespesa: this.despesaRef,
      dsDescricao: this.modalCriarEditarReceitaForm.get('nomeReceita').value,
      tpStatus: this.modalCriarEditarReceitaForm.get('tipoReceita').value,
      dvlTotal: this.valorReceitaControl.value,
      dsMes: this.pesquisaForm.get('cbMes').value,
      dsAno: this.pesquisaForm.get('cbAno').value,
      idFuncionario: Number(this.sessaoService.getIdLogin()),
      idOrdem: ordem,
      tpFixasObrigatorias: (checkDespesaObrigatoria == true ? 'S' : 'N'),
      tpDespesaDebitoCartao: 'N',
      idDetalheDespesaDebitoCartao: null
    };

    this.lancamentosService.gravarReceita(request).toPromise().then(() => {
      this.resetModalCriarEditarReceita();
      this.carregarDespesas();
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao gravar a receita.');
      });
  }

  onReceitaSelecionada(receita: DespesasFixasMensais) {
    this.setReceitaSelecionada(receita);

    this.eventModalConfirmacao = "ExcluirReceitaSelecionada";
    this.mensagemModalConfirmacao = "Deseja realmente excluir o item: ".concat(receita.dsDescricao).concat(" ?");

    this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
  }

  confirmExcluirReceita() {
    let receita = this.receitaSelecionada;

    this.lancamentosService.excluirReceita(receita.idDespesa, receita.idOrdem).toPromise().then(() => {
      this.carregarDespesas();
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao excluir a receita.');
      });
  }

  atualizarOrdemLinhaReceitaService(idDespesa: number, iOrdemAtual: number, iNovaOrdem) {
    this.lancamentosService.atualizarOrdemLinhaReceita(idDespesa, iOrdemAtual, iNovaOrdem).toPromise().then(() => {
      this.carregarDespesas();
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao atualizar a ordem da linha de receita.');
      });
  }

  /* -------------- Despesas Fixas Mensais -------------- */
  confirmExcluirTodosLancamentos() {
    this.lancamentosService.excluirTodosLancamentos(this.despesaRef).toPromise().then(() => {
      this.carregarDespesas();
      this.mensagens.enviarMensagem("Lançamentos excluido com sucesso!", TipoMensagem.Sucesso);
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao excluir todos os lançamentos.');
      });
  }

  atualizarOrdemLinhaDespesaService(idDespesa: number, iOrdemAtual: number, iNovaOrdem) {
    this.lancamentosService.atualizarOrdemLinhaDespesa(idDespesa, iOrdemAtual, iNovaOrdem).toPromise().then(() => {
      this.carregarDespesas();
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao atualizar a ordem da linha de despesa.');
      });
  }

  onRemoveDespesaConsolidada() {
    let despesas = this.getDespesasChecked();

    if (despesas.length === 0) {
      this.mensagens.enviarMensagem("Necessário marcar alguma despesa para desassociar.", TipoMensagem.Generica);
      return;
    }

    despesas.forEach((despesa) => {
      this.lancamentosService.desassociarDespesasConsolidacao(despesa.idDespesa, despesa.idDetalheDespesa, despesa.idConsolidacao).toPromise().then(() => {
      },
        error => {
          handleApiError(error, this.mensagens, 'Ocorreu um erro ao desassociar a despesa consolidada.');
          return;
        });
    })

    this.closeModal();
    this.carregarDespesas();
    this.mensagens.enviarMensagem("Despesa(s) desassociadas com sucesso!", TipoMensagem.Generica);
  }

  onDesfazerQuitacaoDespesa() {
    let despesas = this.getDespesasCheckedSemLinhaSeparacao();

    if (despesas.length === 0) {
      this.mensagens.enviarMensagem("Necessário marcar alguma despesa para desfazer o pagamento.", TipoMensagem.Generica);
    } else {
      this.eventModalConfirmacao = "DesfazerQuitacaoLancamentos";
      this.mensagemModalConfirmacao = "Deseja *DESFAZER* o pagamento  da(s) despesa(s) selecionadas(s) ?";

      this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
    }
  }

  confirmDesfazerQuitacaoDespesas() {
    let despesas = this.getDespesasCheckedSemLinhaSeparacao();

    this.iniciarSpinner();
    this.lancamentosService.desfazerPagamentoDespesa(despesas).toPromise().then(() => {
      this.fecharSpinner();
      this.closeModal();
      this.carregarDespesas();
    },
      error => {
        this.fecharSpinner();
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao desfazer o pagamento da despesa.');
      });
  }

  confirmExecutarBackup() {
    this.iniciarSpinner();
    this.lancamentosService.executarBackup().subscribe(res => {
      this.fecharSpinner();
      alert(res.data);
      //TODO - Melhorar modal para mensagens grandes.
      //this.mensagens.enviarMensagem(res.mensagem, TipoMensagem.Generica);
    },
      error => {
        this.fecharSpinner();
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao realizar o Backup, contate o desenvolvedor do sistema.');
      });
  }

  onQuitarDespesa() {
    let despesas = this.getDespesasChecked();

    if (despesas.length === 0) {
      this.mensagens.enviarMensagem("Necessário marcar alguma despesa para pagar.", TipoMensagem.Generica);
    } else {
      this.eventModalConfirmacao = "QuitarLancamentos";
      this.mensagemModalConfirmacao = "Deseja quitar a(s) despesa(s) selecionadas(s) ?";

      this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
    }
  }

  confirmQuitarDespesas() {
    let despesas = this.getDespesasCheckedSemLinhaSeparacao();

    this.iniciarSpinner();
    this.lancamentosService.processarPagamentoDespesa(despesas).toPromise().then(() => {
      this.fecharSpinner();
      this.closeModal();
      this.carregarDespesas();
    },
      error => {
        this.fecharSpinner();
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao processar o pagamento da despesa.');
      });
  }

  subirLinhaDespesa(despesa: DespesaMensal) {
    let iOrdemAtual = despesa.idOrdemExibicao;
    let iNovaOrdem = (despesa.idOrdemExibicao - 1);

    this.atualizarOrdemLinhaDespesaService(despesa.idDespesa, iOrdemAtual, iNovaOrdem);
  }

  descerLinhaDespesa(despesa: DespesaMensal) {
    let iOrdemAtual = despesa.idOrdemExibicao;
    let iNovaOrdem = (despesa.idOrdemExibicao + 1);

    this.atualizarOrdemLinhaDespesaService(despesa.idDespesa, iOrdemAtual, iNovaOrdem);
  }

  onNovaLinhaSeparacao() {
    let request = this.obterNovaDespesaObjeto(-1);
    request.tpLinhaSeparacao = 'S';

    this.gravarDespesa(request);
  }

  onNovaDespesaConsolidacao() {
    let despesas = this.getDespesasChecked();

    if (despesas.length === 0) {
      this.modalConsolidacaoDespesasMensaisForm.get('nomeConsolidacao').reset();
      this.modalRefConsolidacaoDespesasMensais = this.modalService.show(this.modalConsolidacaoDespesasMensais);
      setarFocoCampo("nomeConsolidacao");
    } else {
      // Realiza a associação das despesas marcadas a despesa de consolidacao (para agrupar)
      let despesasConsolidacaoMarcadas = this.getDespesasConsolidacaoChecked();

      if (despesasConsolidacaoMarcadas.length <= 0) {
        this.mensagens.enviarMensagem("Necessário selecionar um grupo.", TipoMensagem.Alerta);
        return;
      }

      if (despesasConsolidacaoMarcadas.length > 1) {
        this.mensagens.enviarMensagem("Selecione somente uma despesa de agrupamento por vez.", TipoMensagem.Alerta);
        return;
      }

      let despesasMarcadas = this.getDespesasCheckedSemConsolidacao();
      if (despesasMarcadas.length <= 0) {
        this.mensagens.enviarMensagem("Selecione uma ou mais despesas para agrupar.", TipoMensagem.Generica);
        return;
      } else {
        this.processarConsolidarDespesas(despesasMarcadas.length);
      }
    }
  }

  closeModalConsolidacaoDespesasMensais(): void {
    this.modalRefConsolidacaoDespesasMensais.hide();
    this.modalRefConsolidacaoDespesasMensais = undefined;
  }

  processarConsolidarDespesas(qtdeItems: number) {
    this.eventModalConfirmacao = "ConsolidarDespesas";
    this.mensagemModalConfirmacao = "Deseja agrupar a(s) " + qtdeItems + " despesa(s) selecionada(s) ?";

    this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
  }

  confirmExecutarConsolidacao() {
    this.iniciarSpinner();

    let despesaConsolidacaoId = this.getDespesasConsolidacaoChecked()[0].idConsolidacao;
    let despesasElegiveis = this.getDespesasCheckedSemConsolidacao();

    this.lancamentosService.consolidarDespesasMensais(despesaConsolidacaoId, despesasElegiveis).toPromise().then(() => {
      this.mensagens.enviarMensagem("Agrupamento concluido com sucesso!", TipoMensagem.Sucesso);
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao consolidar as despesas mensais.');
        return;
      });

    this.fecharSpinner();
    this.carregarDespesas();
  }

  onNovaDespesa() {
    if (null == this.despesaRef) {
      this.mensagens.enviarMensagem("Necessário primeiro criar uma nova receita.", TipoMensagem.Generica);
    } else {
      this.carregarDetalheDespesa(this.despesaRef, null, -1)
    }
  }

  obterNovaDespesaObjeto(idDetalheDespesa: number) {
    let novaDespesa: DespesaMensal = {
      idDespesa: this.despesaRef,
      idDetalheDespesa: idDetalheDespesa,
      idConsolidacao: 0,
      dsTituloDespesa: "",
      dsNomeDespesa: "",
      dsExtratoDespesa: "Para salvar esta despesa, é necessário digitar a Descrição da Despesa e Limite Despesa.",
      vlLimite: "0,00",
      vlLimiteExibicao: "0,00",
      vlTotalDespesa: "0,00",
      idOrdemExibicao: null,
      idFuncionario: Number(this.sessaoService.getIdLogin()),
      idEmprestimo: null,
      tpReprocessar: 'N',
      tpEmprestimo: 'N',
      tpPoupanca: 'N',
      tpPoupancaNegativa: 'N',
      tpAnotacao: 'N',
      tpDebitoAutomatico: 'N',
      tpMeta: 'N',
      tpLinhaSeparacao: 'N',
      tpDespesaReversa: 'N',
      tpRelatorio: 'N',
      tpDebitoCartao: 'N',
      tpEmprestimoAPagar: 'N',
      tpReferenciaSaldoMesAnterior: 'N',
      tpVisualizacaoTemp: 'N',
      tpDespesaCompartilhada: 'N',
      tpDespesaConsolidacao: 'N',
      isNovaDespesa: true
    }

    return novaDespesa;
  }

  gravarDespesa(despesa: DespesaMensal) {
    this.lancamentosService.gravarDespesaMensal(despesa).toPromise().then(() => {
      this.carregarDespesas();
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao gravar a despesa mensal.');
      });
  }

  onExcluirDespesa() {
    let despesas = this.getDespesasChecked();

    if (despesas.length === 0) {
      this.mensagens.enviarMensagem("Necessário marcar alguma despesa para excluir.", TipoMensagem.Generica);
    } else {
      this.modalRef = this.modalService.show(this.modalConfirmacaoExcluirDespesa);
    }
  }

  confirmCriarConsolidacao() {
    let nome = this.modalConsolidacaoDespesasMensaisForm.get('nomeConsolidacao').value;

    if (nome == null || nome == "") {
      this.mensagens.enviarMensagem("Necessário digitar o nome do grupo.", TipoMensagem.Generica);
      return;
    }

    // cria uma nova despesa de consolidação
    let request = this.obterNovaDespesaObjeto(-1);
    request.dsTituloDespesa = nome;
    request.dsNomeDespesa = nome;
    request.tpDespesaConsolidacao = 'S';

    this.closeModalConsolidacaoDespesasMensais();
    this.gravarDespesa(request);
  }

  confirmValidarAutenticidade() {
    let usuario = this.modalAutenticacaoForm.get('usuario').value;
    let senha = this.modalAutenticacaoForm.get('senha').value;

    if (usuario == "" || senha == "") {
      this.mensagens.enviarMensagem("Necessário digitar o usuario e senha.", TipoMensagem.Generica);
      return;
    }

    this.loginService.autenticar(usuario, senha).toPromise().then(res => {
      this.closeModal();
      this.abrirModalExcluirTodosLancamentos();
    },
      err => {
        if (this.quantidadeTentativasAutenticacao == 0) {
          this.closeModal();
          this.router.navigate(['login']);
        } else if (err.status == 401) {
          this.mensagens.enviarMensagem("A autenticação falhou!, voce possui mais " + (this.quantidadeTentativasAutenticacao--) + " tentativa(s)", TipoMensagem.Alerta);
        }
      });
  }

  confirmExcluirDespesas() {
    let despesas = this.getDespesasChecked();

    despesas.forEach((despesa) => {
      this.lancamentosService.excluirDespesa(despesa.idDespesa, despesa.idDetalheDespesa, despesa.idOrdemExibicao).toPromise().then(() => {
        this.detalheService.excluirDetalheDespesa(despesa.idDespesa, despesa.idDetalheDespesa, -1).toPromise().then(() => { },
          error => {
            handleApiError(error, this.mensagens, 'Ocorreu um erro ao excluir o detalhe da despesa.');
            return;
          });
      },
        err => {
          console.log(err);
          return;
        });
    })

    this.closeModal();
    this.carregarDespesas();
  }

  processarImportacao() {
    this.eventModalConfirmacao = "ImportacaoLancamentos";
    this.mensagemModalConfirmacao = (this.despesaRef !== null ?
      "ATENÇÃO: Neste mês esta despesa ja foi processada, deseja atualizar os lançamentos?" :
      "Deseja realizar o processamento da despesa mensal para este mês?");

    this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
  }

  confirmImportacaoLancamentos() {
    this.iniciarSpinner();

    let idDespesa = (this.despesaRef !== null ? this.despesaRef : 0);
    let mesReferencia = this.pesquisaForm.get('cbMes').value;
    let anoReferencia = this.pesquisaForm.get('cbAno').value;

    this.lancamentosService.processarImportacaoLancamentos(idDespesa, mesReferencia, anoReferencia).toPromise().then(() => {
      this.fecharSpinner();
      this.carregarDespesas();
      this.mensagens.enviarMensagem("Processamento concluido com sucesso!", TipoMensagem.Sucesso);
    },
      error => {
        this.fecharSpinner();
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao processar a importação de lançamentos.');
      });
  }

  gravarParametrizacao() {
    let request: ConfiguracaoLancamentos = {
      dataViradaMes: this.modalParametrizacaoForm.get('dataVirada').value,
      bviradaAutomatica: this.modalParametrizacaoForm.get('checkViradaAutomatica').value,
      idFuncionario: Number(this.sessaoService.getIdLogin())
    };

    this.lancamentosService.gravarParametrizacao(request).toPromise().then(() => {
      this.mensagens.enviarMensagem("Parametros gravados com sucesso!", TipoMensagem.Sucesso);
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao gravar as parametrizações, tente novamente mais tarde.');
      });
  }

  executarBackup() {
    this.eventModalConfirmacao = "ExecutarBackup";
    this.mensagemModalConfirmacao = "Deseja executar o Backup da Base de Dados?";

    this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
  }

  excluirTodosLancamentos() {
    let mes = this.pesquisaForm.get('cbMes').value;
    let ano = this.pesquisaForm.get('cbAno').value;
    let isDespesaExistente = (this.despesaRef !== null);

    if (!isDespesaExistente) {
      this.mensagens.enviarMensagem("Não é possivel excluir lançamentos que não foram processados e/ou não existem.", TipoMensagem.Generica);
      return;
    }

    if (mes <= this.getMesAtual() && ano <= this.getAnoAtual()) {
      this.modalRef = this.modalService.show(this.modalAutenticacaoUsuario);
    } else {
      this.abrirModalExcluirTodosLancamentos();
    }
  }

  abrirModalExcluirTodosLancamentos() {
    this.eventModalConfirmacao = "ExcluirTodosLancamentos";
    this.mensagemModalConfirmacao = "Atenção: Deseja realmente excluir todos os lançamentos mensais?";
    this.modalRef = this.modalService.show(this.modalConfirmacaoEventos);
  }

  obterDetalhesLabelQuitacaoMes() {
    this.lancamentosService.obterExtratoDespesaQuitacaoMes(this.despesaRef).toPromise().then((res) => {
      alert('CONSULTA DE DESPESAS Á QUITAR: \r\n \r\nValor R$   -   DESCRIÇÃO \r\n \r\n' + res.data)
    },
      error => {
        handleApiError(error, this.mensagens, 'Ocorreu um erro ao obter os dados do extrato de quitação, tente novamente mais tarde.');
      });
  }

  visualizarDespesasMesAnterior() {
    this.validarMesPesquisa("-");
    this.carregarDespesas();
  }

  visualizarDespesasMesPosterior() {
    this.validarMesPesquisa("+");
    this.carregarDespesas();
  }

  visualizarDespesasMesAtual() {
    this.validarMesPesquisa("*");
    this.carregarDespesas()
  }

  validarMesPesquisa(ref: String) {
    let mes = this.pesquisaForm.get('cbMes').value;
    let ano = this.pesquisaForm.get('cbAno').value;

    if (ref == "*") {
      mes = this.parametrizacoes.mesReferencia;
      ano = this.parametrizacoes.anoReferencia;
    } else {
      mes = (ref == "+" ? (parseInt(mes) + 1) : (parseInt(mes) - 1));
    }

    mes = (mes <= 9 ? "0".concat(mes) : mes);

    if (mes <= 0) {
      mes = "12";
      ano = (parseInt(ano) - 1);
    } else if (mes == 13) {
      mes = "01";
      ano = (parseInt(ano) + 1);
    }

    this.pesquisaForm = this.formBuilder.group({
      cbMes: [mes, Validators.required],
      cbAno: [ano, Validators.required]
    });
  }

  confirmEventModal() {
    this.closeModal();

    switch (this.eventModalConfirmacao) {
      case 'ImportacaoLancamentos': {
        this.confirmImportacaoLancamentos();
        break;
      }
      case 'ExcluirReceitaSelecionada': {
        this.confirmExcluirReceita();
        break;
      }
      case 'ExcluirTodosLancamentos': {
        this.confirmExcluirTodosLancamentos();
        break;
      }
      case 'QuitarLancamentos': {
        this.confirmQuitarDespesas();
        break;
      }
      case 'DesfazerQuitacaoLancamentos': {
        this.confirmDesfazerQuitacaoDespesas();
        break;
      }
      case 'ExecutarBackup': {
        this.confirmExecutarBackup();
        break;
      }
      case 'ConsolidarDespesas': {
        this.confirmExecutarConsolidacao();
        break;
      }
      default: {
      }
    }

    this.eventModalConfirmacao = "";
  }

  onCheckDespesaChange(checked, despesa) {
    despesa.checked = checked;

    let despesas = this._despesasCheckbox.getValue();
    let index = despesas.findIndex((d) => d.idDetalheDespesa === despesa.idDetalheDespesa);

    if (index >= 0) {
      despesas[index].checked = checked;
    } else {
      despesas.push({ ...despesa });
    }

    this._despesasCheckbox.next(despesas);
    this.atualizarVisibilidadeBarraAcoesDespesas();
  }

  onMarcarDesmarcarCheckBoxes() {
    let checksMarcadas = (this.checkboxesMarcadas == true ? false : true);
    this.changeCheckBoxesDespesas(checksMarcadas);
    this.checkboxesMarcadas = checksMarcadas;
  }

  changeCheckBoxesDespesas(checked: boolean) {
    this.resetDespesasCheckbox();
    let despesas = this._despesasCheckbox.getValue();

    this.lancamentosMensais.forEach(despesa => {
      despesa.checked = checked;
      despesas.push({ ...despesa });
    });

    this._despesasCheckbox.next(despesas);
    this.atualizarVisibilidadeBarraAcoesDespesas();
  }

  getDespesasChecked() {
    return this._despesasCheckbox.getValue().filter((d) => d.checked === true);
  }

  getDespesasConsolidacaoChecked() {
    return this._despesasCheckbox.getValue().filter((d) => d.checked === true && d.tpDespesaConsolidacao === 'S');
  }

  getDespesasCheckedSemLinhaSeparacao() {
    return this._despesasCheckbox.getValue().filter((d) => d.checked === true && d.tpLinhaSeparacao == 'N');
  }

  getDespesasCheckedSemConsolidacao() {
    return this._despesasCheckbox.getValue().filter((d) => d.checked === true && d.tpLinhaSeparacao == 'N' && d.tpDespesaConsolidacao === 'N');
  }

  resetDespesasCheckbox() {
    this._despesasCheckbox.next([]);
    this.atualizarVisibilidadeBarraAcoesDespesas();
  }

  /* -------------- Modal Detalhe Despesas Mensais -------------- */
  carregarDetalheDespesa(idDespesa: number, idDetalheDespesa: number, ordemExibicao: number) {
    if (this.modalRefExibirDespesasConsolidadas) {
      this.fecharModalExibirDespesasConsolidadas();
    }

    this.detalheService.enviaMensagem(idDespesa, idDetalheDespesa, ordemExibicao, Number(this.sessaoService.getIdLogin()), this.pesquisaForm.get('cbMes').value, this.pesquisaForm.get('cbAno').value);
  }

  fecharModalExibirDespesasConsolidadas() {
    this.modalRefExibirDespesasConsolidadas.hide();
    this.modalRefExibirDespesasConsolidadas = undefined;
  }

  /* -------------- Metodos Gerais -------------- */
  closeModal(): void {
    this.modalRef.hide();
  }

  getDataAtual() {
    return formatDate(Date.now(), 'dd/MM/yyyy', 'en-US');
  }

  getMesAtual() {
    return formatDate(Date.now(), 'MM', 'en-US');
  }

  getAnoAtual() {
    return formatDate(Date.now(), 'yyyy', 'en-US');
  }

  /* -------------- Spinner --------------- */
  iniciarSpinner() {
    this.mensagens.enviarMensagem(null, TipoMensagem.Spinner);
  }

  fecharSpinner() {
    this.mensagens.enviarMensagem(null, null);
  }

  receitaMap = {
    '+': {
      textClass: 'font-color-receita-positiva',
      badgeClass: 'badge-success',
      icon: 'fas fa-plus'
    },
    '-': {
      textClass: 'font-color-receita-negativa',
      badgeClass: 'badge-danger',
      icon: 'fas fa-minus'
    },
    '< i >': {
      textClass: 'font-color-receita-anotacao',
      badgeClass: 'badge-info',
      icon: 'far fa-sticky-note'
    },
    'P(+)': {
      textClass: 'font-color-poupanca-positiva',
      badgeClass: 'badge-info',
      icon: 'fa fa-key',
      bgColor: '#3b6bd3'
    },
    'P(-)': {
      textClass: 'font-color-poupanca-negativa',
      badgeClass: 'badge-info',
      icon: 'fa fa-key',
      bgColor: '#ee5569'
    },
    '->': {
      textClass: 'font-color-receita-adiantada',
      badgeClass: 'badge-info',
      icon: 'fa fa-share',
      bgColor: '#e98c00'
    },
    'PVD+': {
      textClass: 'font-color-reserva-previdencia',
      badgeClass: 'badge-info',
      icon: 'fa fa-calculator',
      bgColor: '#99126585'
    },
    '< X >': {
      textClass: 'font-color-linha-separacao'
    }
  };

  getPercentualClass(status: string): string {
    return {
      'Baixo': 'text-info',
      'Medio': 'text-success',
      'Alto': 'text-warning',
      'Altissimo': 'text-danger'
    }[status] || '';
  }

  getPercentualIcon(status: string): string {
    return {
      'Baixo': 'fas fa-caret-down me-1',
      'Medio': 'fas fa-caret-down me-1',
      'Alto': 'fas fa-caret-up me-1',
      'Altissimo': 'fas fa-caret-up me-1 pisca'
    }[status] || '';
  }

  getPercentualReceitaClass(status: string): string {
    return {
      'Baixo': 'text-success',
      'Medio': 'text-warning',
      'Alto': 'text-danger',
      'Altissimo': 'text-danger'
    }[status] || '';
  }

  getPercentualReceitaIcon(status: string): string {
    return {
      'Baixo': 'fas fa-caret-down me-1',
      'Medio': 'fas fa-caret-up me-1',
      'Alto': 'fas fa-caret-up me-1',
      'Altissimo': 'fas fa-caret-up me-1 pisca'
    }[status] || '';
  }

  getTituloColor(d: any): string {
    if (d.tpEmprestimo === 'S') return '#6c0b75';
    if (d.tpAnotacao === 'S') return '#2988a5';
    if (d.tpRelatorio === 'S') return '#8a6b16';
    if (d.tpPoupanca === 'S') return '#3d8836';
    return '#000000';
  }

  getBadges(d: any): { label: string, color: string, icon?: string }[] {
    const badges = [];
    if (d.tpDebitoCartao === 'S') badges.push({ label: 'Débito', color: '#d65e2e' });
    if (d.statusPagamento === 'Pendente' && !this.hasTipoEspecial(d)) badges.push({ label: 'Á Pagar', color: '#ee5569' });
    if (d.statusPagamento === 'Pago' && !this.hasTipoEspecial(d)) badges.push({ label: 'Pago', color: '#28a745', icon: 'fa fa-check' });
    if (d.tpRelatorio === 'S') badges.push({ label: 'Relatório', color: '#8a6b16' });
    if (d.tpEmprestimo === 'S') badges.push({ label: 'Empréstimo', color: '#6c0b75' });
    if (d.tpAnotacao === 'S') badges.push({ label: 'Rascunho', color: '#2988a5' });
    if (d.tpPoupanca === 'S') badges.push({ label: 'Poupança', color: '#3baf31', icon: 'fa fa-plus' });
    return badges;
  }

  hasTipoEspecial(d: any): boolean {
    return d.tpRelatorio === 'S' || d.tpEmprestimo === 'S' || d.tpAnotacao === 'S' || d.tpPoupanca === 'S';
  }
}

async function setarFocoCampo(inputName: string) {
  await aguardarTempo(500); // Aguarda 1/2 segundo
  const campoInput = document.getElementById(inputName) as HTMLInputElement;

  // Define o foco no campo
  campoInput.focus();
}

async function aguardarTempo(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}