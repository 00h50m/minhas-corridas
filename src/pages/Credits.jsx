// Créditos e licenças de conteúdo de terceiros: o modelo anatômico 3D (CC BY-SA 4.0) e as bibliotecas.
import { Link } from 'react-router-dom'
import { TopBar } from '../components/ui.jsx'

const A = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>

export default function Credits() {
  return (
    <>
      <TopBar title="Créditos" back="/ajustes" />
      <article className="page legal" data-testid="credits">
        <h1>Créditos e licenças</h1>

        <h2>Modelo anatômico 3D (fadiga muscular)</h2>
        <p>O corpo em 3D do Painel é o arquivo <b>atleta.glb</b>, uma adaptação da <b>Gavu</b> (pacote <A href="https://github.com/gavu-company/gavu-dashboards/tree/v1.0.2">gavu-dashboards v1.0.2</A>) do modelo <A href="https://github.com/Charleeh/ecorche/tree/320805e06aee51e2e6f6b22533eb2a59d43f2d4d">Écorché</A>, de Charleeh, que usa geometria de:</p>
        <ul>
          <li><b>BodyParts3D</b>, © The Database Center for Life Science, licença <A href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</A> (<A href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html">termos</A>);</li>
          <li><b>Z-Anatomy</b>, de Gauthier Kervyn, licença <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A> (<A href="https://www.z-anatomy.com/">z-anatomy.com</A>), parte pela exportação do <A href="https://github.com/JohanBellander/BodyExplorer/tree/7d04bf3c4de2bd9cb234dd51d7e6857c099afafd">BodyExplorer</A>, de Johan Bellander.</li>
        </ul>
        <p><b>Licença do modelo:</b> Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional (<A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A>). Quem redistribuir o arquivo ou uma adaptação dele deve manter estes créditos e a mesma licença.</p>
        <p><b>Mudanças feitas pelo PaceOn:</b> o arquivo foi extraído do pacote da Gavu sem alteração na malha nem nos materiais. Ao exibir, o app pinta cada grupo muscular com a cor do estado de fadiga estimado e destaca o grupo tocado. O corpo em 2D é um desenho próprio do PaceOn e não usa o modelo.</p>
        <p>Arquivos que acompanham o modelo: <a href="/anatomia/creditos.txt">créditos da Gavu</a> · <a href="/anatomia/ATTRIBUTION.md">créditos e mudanças anteriores (Écorché)</a> · <a href="/anatomia/CC-BY-SA-4.0.txt">texto da licença</a> · <a href="/anatomia/atleta.glb" download>atleta.glb</a></p>
        <p className="muted small">A figura ilustra grupos musculares de um corpo de referência. A fadiga mostrada é uma estimativa a partir dos treinos registrados, não um diagnóstico.</p>

        <h2>Bibliotecas</h2>
        <ul>
          <li><A href="https://threejs.org/">Three.js</A> (corpo em 3D), licença MIT.</li>
          <li><A href="https://echarts.apache.org/">Apache ECharts</A> (gráficos de desempenho), licença Apache 2.0.</li>
        </ul>

        <p style={{ marginTop: 24 }}><Link to="/painel" className="btn btn-block">Voltar ao Painel</Link></p>
      </article>
    </>
  )
}
