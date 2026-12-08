import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { Kit, type Finish } from '../render3d/kitbash';
import { vrand } from '../render3d/handcraft';

export class HouseKit extends Kit {
  private readonly finishes = new Map<Finish, CanvasTexture>();

  override mat(color: string, finish: Finish = 'paint', key = '') {
    const material = super.mat(color, finish, key);
    if ((finish === 'wood' || finish === 'fabric') && material instanceof MeshStandardMaterial && !material.map) {
      let texture = this.finishes.get(finish);
      if (!texture) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const context = canvas.getContext('2d')!;
        const random = vrand(127);
        context.fillStyle = '#fff';
        context.fillRect(0,0,128,128);
        if (finish === 'wood') {
          for (let i = 0; i < 58; i++) {
            const y = random() * 128;
            const wave = random() * 3;
            context.strokeStyle = 'rgba(123,99,77,.12)';
            context.lineWidth = .5 + random() * .6;
            context.beginPath();
            context.moveTo(0,y);
            context.bezierCurveTo(38,y+wave,79,y-wave,128,y);
            context.stroke();
          }
        } else {
          context.fillStyle = 'rgba(95,89,83,.08)';
          for (let i = 0; i < 128; i += 3) {
            context.fillRect(i,0,1,128);
            context.fillRect(0,i,128,1);
          }
        }
        texture = this.own(new CanvasTexture(canvas));
        texture.wrapS = texture.wrapT = RepeatWrapping;
        texture.colorSpace = SRGBColorSpace;
        this.finishes.set(finish,texture);
      }
      material.map = texture;
      material.needsUpdate = true;
    }
    return material;
  }
}
